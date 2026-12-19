package com.revibeflip.service;

import com.revibeflip.dto.finance.FinanceDtos.CompleteSellerPayoutRequest;
import com.revibeflip.dto.finance.FinanceDtos.SellerPayoutDto;
import com.revibeflip.entity.Order;
import com.revibeflip.entity.Payment;
import com.revibeflip.entity.SellerPayout;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.*;
import com.revibeflip.repository.DisputeRepository;
import com.revibeflip.repository.OrderRepository;
import com.revibeflip.repository.PaymentRepository;
import com.revibeflip.repository.SellerPayoutRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

/**
 * Module de gestion manuelle des reversements vendeurs via Wave Business.
 * Garanti sans double paiement (verrou pessimiste + contrainte UNIQUE order_id)
 * et bloqué tant qu'un litige est ouvert.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class SellerPayoutService {

    private static final Set<DisputeStatus> ACTIVE_DISPUTE_STATUSES = Set.of(
            DisputeStatus.OPEN,
            DisputeStatus.UNDER_REVIEW,
            DisputeStatus.INFO_REQUESTED
    );

    private final SellerPayoutRepository sellerPayoutRepository;
    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final DisputeRepository disputeRepository;
    private final LedgerService ledgerService;
    private final FinancialJournalService financialJournalService;
    private final NotificationService notificationService;
    private final AdminService adminService;

    /**
     * Crée automatiquement une demande de reversement lors de la confirmation de réception en mode Wave manuel.
     * Opération strictement idempotente grâce au verrou et à la contrainte unique sur order_id.
     */
    @Transactional
    public SellerPayoutDto createPayoutRequestOnReceiptConfirmed(Order inputOrder) {
        Order order = orderRepository.findByIdForUpdate(inputOrder.getId())
                .orElseThrow(() -> new IllegalArgumentException("Commande introuvable."));

        if (order.getStatus() == OrderStatus.DISPUTED
                || disputeRepository.existsByOrderIdAndStatusIn(order.getId(), ACTIVE_DISPUTE_STATUSES)) {
            throw new IllegalStateException("Reversement bloqué : un litige actif concerne la commande " + order.getOrderNumber() + ".");
        }

        Payment payment = paymentRepository.findByOrderIdForUpdate(order.getId())
                .orElseThrow(() -> new IllegalStateException("Paiement introuvable pour la commande " + order.getOrderNumber() + "."));

        if (payment.getStatus() != PaymentStatus.SUCCESS) {
            throw new IllegalStateException("Impossible de créer une demande de reversement : le paiement acheteur n'est pas confirmé.");
        }

        SellerPayout existing = sellerPayoutRepository.findByOrderIdForUpdate(order.getId()).orElse(null);
        if (existing != null) {
            return SellerPayoutDto.fromEntity(existing);
        }

        if (order.getStatus() == OrderStatus.DELIVERED || order.getStatus() == OrderStatus.PAID_ESCROW_LOCKED || order.getStatus() == OrderStatus.SHIPPED) {
            if (OrderStateMachine.canTransition(order.getStatus(), OrderStatus.COMPLETED)) {
                order.setStatus(OrderStatus.COMPLETED);
                orderRepository.save(order);
            }
        }

        payment.setPayoutStatus(PayoutStatus.PENDING);
        paymentRepository.save(payment);

        User seller = order.getSeller();
        SellerPayout payout = SellerPayout.builder()
                .order(order)
                .seller(seller)
                .orderNumber(order.getOrderNumber())
                .salePrice(order.getItemPrice())
                .platformCommission(order.getPlatformCommission())
                .netAmount(order.getSellerPayout())
                .status(PayoutStatus.PENDING)
                .beneficiaryName(seller.getFullName())
                .beneficiaryPhone(seller.getPhone())
                .blockedByDispute(false)
                .createdAt(LocalDateTime.now())
                .build();

        SellerPayout saved = sellerPayoutRepository.save(payout);

        financialJournalService.recordOperation(
                FinancialOperationType.PAYOUT_REQUESTED,
                saved.getNetAmount(),
                order,
                payment,
                order.getBuyer(),
                "PENDING",
                null,
                "Demande de reversement créée automatiquement après confirmation de réception — Commande " + order.getOrderNumber(),
                null,
                null
        );

        notificationService.createNotification(
                seller,
                "Reversement en attente",
                "La réception de la commande " + order.getOrderNumber() + " est confirmée. Un reversement net de "
                        + saved.getNetAmount().toPlainString() + " FCFA est en attente de traitement via Wave Business.",
                NotificationType.PAYOUT_PENDING,
                "/orders/" + order.getId()
        );

        financialJournalService.notifyFinanceAndAdmins(
                Set.of(Role.ROLE_FINANCIAL_MANAGER, Role.ROLE_ADMIN),
                NotificationType.PAYOUT_PENDING,
                "Commande prête pour reversement",
                "La commande " + order.getOrderNumber() + " (" + saved.getNetAmount().toPlainString()
                        + " FCFA net pour " + seller.getFullName() + ") est prête pour reversement Wave.",
                "/finance?tab=payouts"
        );

        return SellerPayoutDto.fromEntity(saved);
    }

    /**
     * Enregistre l'exécution réelle du transfert manuel effectué sur Wave Business par le Gestionnaire financier.
     * Protège strictement contre le double paiement d'un vendeur sur la même commande.
     */
    @Transactional
    public SellerPayoutDto completeManualPayout(Long payoutId, CompleteSellerPayoutRequest request, User operator) {
        if (!request.isTransferVerified()) {
            throw new IllegalArgumentException("La vérification réelle du virement sur Wave Business est obligatoire.");
        }

        SellerPayout payout = sellerPayoutRepository.findByIdForUpdate(payoutId)
                .orElseThrow(() -> new IllegalArgumentException("Demande de reversement introuvable."));

        Order order = orderRepository.findByIdForUpdate(payout.getOrder().getId())
                .orElseThrow(() -> new IllegalStateException("Commande associée introuvable."));

        Payment payment = paymentRepository.findByOrderIdForUpdate(order.getId())
                .orElseThrow(() -> new IllegalStateException("Paiement associé introuvable."));

        // Garde-fou anti-double paiement strict
        if (payout.getStatus() == PayoutStatus.COMPLETED
                || payment.getPayoutStatus() == PayoutStatus.COMPLETED
                || payment.getEscrowStatus() == EscrowStatus.RELEASED_TO_SELLER) {
            throw new IllegalStateException("Paiement vendeur bloqué : ce reversement a déjà été effectué pour la commande " + order.getOrderNumber() + ".");
        }

        if (payment.getEscrowStatus() == EscrowStatus.REFUNDED_TO_BUYER || payment.getStatus() == PaymentStatus.REFUNDED) {
            throw new IllegalStateException("Impossible de reverser : cette commande a été remboursée à l'acheteur.");
        }

        if (Boolean.TRUE.equals(payout.getBlockedByDispute())
                || order.getStatus() == OrderStatus.DISPUTED
                || disputeRepository.existsByOrderIdAndStatusIn(order.getId(), ACTIVE_DISPUTE_STATUSES)) {
            throw new IllegalStateException("Reversement bloqué : un litige est toujours en cours sur cette commande.");
        }

        String rawWaveRef = request.getWaveTransferReference() != null ? request.getWaveTransferReference().trim() : "";
        String waveRef = rawWaveRef.isEmpty()
                ? "WV-PAYOUT-" + order.getOrderNumber() + "-" + System.currentTimeMillis()
                : rawWaveRef;
        if (sellerPayoutRepository.existsByWaveTransferReference(waveRef)) {
            throw new IllegalStateException("Cette référence de virement Wave (" + waveRef + ") est déjà utilisée sur un autre reversement.");
        }

        LocalDateTime transferDate = request.getTransferDate() != null ? request.getTransferDate() : LocalDateTime.now();
        LocalDateTime now = LocalDateTime.now();

        payout.setAmountSent(request.getAmountSent());
        payout.setWaveTransferReference(waveRef);
        payout.setTransferDate(transferDate);
        payout.setBeneficiaryName(request.getBeneficiaryName().trim());
        payout.setBeneficiaryPhone(request.getBeneficiaryPhone().trim());
        payout.setProofImageUrl(request.getProofImageUrl());
        payout.setOperatorUserId(operator.getId());
        payout.setOperatorName(operator.getFullName());
        payout.setNotes(request.getNotes());
        payout.setStatus(PayoutStatus.COMPLETED);
        payout.setCompletedAt(now);
        SellerPayout saved = sellerPayoutRepository.save(payout);

        payment.setPayoutStatus(PayoutStatus.COMPLETED);
        payment.setPayoutReference(waveRef);
        payment.setPayoutDate(transferDate);
        payment.setPayoutRecipientPhone(request.getBeneficiaryPhone().trim());
        payment.setEscrowStatus(EscrowStatus.RELEASED_TO_SELLER);
        payment.setEscrowReleasedDate(now);
        paymentRepository.save(payment);

        if (order.getStatus() != OrderStatus.COMPLETED && OrderStateMachine.canTransition(order.getStatus(), OrderStatus.COMPLETED)) {
            order.setStatus(OrderStatus.COMPLETED);
            orderRepository.save(order);
        }

        ledgerService.recordReleaseToSeller(order, payment.getTransactionReference());

        financialJournalService.recordOperation(
                FinancialOperationType.PAYOUT_COMPLETED,
                request.getAmountSent(),
                order,
                payment,
                operator,
                "COMPLETED",
                waveRef,
                "Reversement manuel Wave Business effectué vers " + saved.getBeneficiaryName()
                        + " (" + saved.getBeneficiaryPhone() + ") — Commande " + order.getOrderNumber(),
                request.getNotes(),
                null
        );

        adminService.logAdminAction(
                operator,
                "FINANCE_PAYOUT_COMPLETED",
                "SELLER_PAYOUT",
                String.valueOf(saved.getId()),
                "Reversement effectué pour " + order.getOrderNumber() + " : " + request.getAmountSent() + " FCFA (Réf Wave " + waveRef + ")"
        );

        notificationService.createNotification(
                order.getSeller(),
                "Reversement effectué",
                "Votre reversement de " + request.getAmountSent().toPlainString() + " FCFA pour la commande "
                        + order.getOrderNumber() + " a été envoyé sur Wave (Réf. " + waveRef + ").",
                NotificationType.PAYOUT_COMPLETED,
                "/orders/" + order.getId()
        );

        financialJournalService.notifyFinanceAndAdmins(
                Set.of(Role.ROLE_ADMIN),
                NotificationType.PAYOUT_COMPLETED,
                "Reversement vendeur enregistré",
                operator.getFullName() + " a validé le reversement de " + request.getAmountSent().toPlainString()
                        + " FCFA au vendeur pour " + order.getOrderNumber() + ".",
                "/finance?tab=payouts"
        );

        return SellerPayoutDto.fromEntity(saved);
    }

    @Transactional(readOnly = true)
    public Page<SellerPayoutDto> listPayouts(PayoutStatus status, Pageable pageable) {
        if (status != null) {
            return sellerPayoutRepository.findByStatusOrderByCreatedAtDesc(status, pageable)
                    .map(SellerPayoutDto::fromEntity);
        }
        return sellerPayoutRepository.findAllByOrderByCreatedAtDesc(pageable)
                .map(SellerPayoutDto::fromEntity);
    }
}
