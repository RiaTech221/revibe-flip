package com.revibeflip.service;

import com.revibeflip.dto.finance.FinanceDtos.AuthorizeRefundRequest;
import com.revibeflip.dto.finance.FinanceDtos.CompleteRefundRequest;
import com.revibeflip.dto.finance.FinanceDtos.RefundDto;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.*;
import com.revibeflip.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Set;

/**
 * Module de gestion des remboursements manuels Wave Business.
 * L'administrateur autorise ; le Gestionnaire financier prépare puis valide après exécution réelle sur Wave.
 */
@Service
@RequiredArgsConstructor
public class RefundService {

    private final RefundRepository refundRepository;
    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final DisputeRepository disputeRepository;
    private final SellerPayoutRepository sellerPayoutRepository;
    private final ProductRepository productRepository;
    private final LedgerService ledgerService;
    private final FinancialJournalService financialJournalService;
    private final NotificationService notificationService;
    private final AdminService adminService;

    @Transactional
    public RefundDto authorizeRefund(AuthorizeRefundRequest request, User admin) {
        if (admin == null || admin.getRole() != Role.ROLE_ADMIN) {
            throw new AccessDeniedException("Seul un administrateur peut autoriser un remboursement.");
        }

        Order order = orderRepository.findByIdForUpdate(request.getOrderId())
                .orElseThrow(() -> new IllegalArgumentException("Commande introuvable."));

        Payment payment = paymentRepository.findByOrderIdForUpdate(order.getId())
                .orElseThrow(() -> new IllegalStateException("Aucun paiement trouvé pour la commande " + order.getOrderNumber() + "."));

        Dispute dispute = null;
        if (request.getDisputeId() != null) {
            dispute = disputeRepository.findById(request.getDisputeId()).orElse(null);
        }

        Refund saved = createAuthorizedRefundForOrder(order, payment, dispute, request.getReason().trim(), admin);

        if (order.getStatus() != OrderStatus.CANCELLED && OrderStateMachine.canTransition(order.getStatus(), OrderStatus.CANCELLED)) {
            order.setStatus(OrderStatus.CANCELLED);
            orderRepository.save(order);
        }

        return RefundDto.fromEntity(saved);
    }

    @Transactional
    public Refund createAuthorizedRefundForOrder(Order order, Payment payment, Dispute dispute, String reason, User admin) {
        if (payment.getStatus() != PaymentStatus.SUCCESS) {
            throw new IllegalStateException("Seul un paiement confirmé peut faire l'objet d'un remboursement.");
        }
        if (payment.getEscrowStatus() == EscrowStatus.RELEASED_TO_SELLER) {
            throw new IllegalStateException("Impossible d'autoriser un remboursement : le reversement au vendeur a déjà été effectué.");
        }
        if (refundRepository.existsByOrderIdAndStatusNot(order.getId(), RefundStatus.CANCELLED)) {
            throw new IllegalStateException("Un dossier de remboursement existe déjà pour la commande " + order.getOrderNumber() + ".");
        }

        sellerPayoutRepository.findByOrderIdForUpdate(order.getId()).ifPresent(payout -> {
            if (payout.getStatus() == PayoutStatus.COMPLETED) {
                throw new IllegalStateException("Impossible de rembourser : le vendeur a déjà reçu le virement.");
            }
            payout.setBlockedByDispute(true);
            payout.setStatus(PayoutStatus.FAILED);
            payout.setNotes("Annulé suite à l'autorisation de remboursement à l'acheteur.");
            sellerPayoutRepository.save(payout);
        });

        LocalDateTime now = LocalDateTime.now();
        Refund refund = Refund.builder()
                .order(order)
                .payment(payment)
                .dispute(dispute)
                .buyer(order.getBuyer())
                .orderNumber(order.getOrderNumber())
                .amount(payment.getAmount())
                .status(RefundStatus.AUTHORIZED)
                .reason(reason)
                .authorizedById(admin.getId())
                .authorizedByName(admin.getFullName())
                .authorizedAt(now)
                .createdAt(now)
                .build();

        Refund saved = refundRepository.save(refund);

        financialJournalService.recordOperation(
                FinancialOperationType.REFUND_AUTHORIZED,
                saved.getAmount(),
                order,
                payment,
                admin,
                "AUTHORIZED",
                payment.getWaveTransactionReference(),
                "Remboursement autorisé par l'administrateur pour la commande " + order.getOrderNumber(),
                reason,
                null
        );

        adminService.logAdminAction(
                admin,
                "FINANCE_REFUND_AUTHORIZED",
                "REFUND",
                String.valueOf(saved.getId()),
                "Remboursement autorisé pour commande " + order.getOrderNumber() + " (" + saved.getAmount() + " FCFA)"
        );

        notificationService.createNotification(
                order.getBuyer(),
                "Remboursement autorisé",
                "Votre remboursement de " + saved.getAmount().toPlainString() + " FCFA pour la commande "
                        + order.getOrderNumber() + " a été autorisé et est en cours de préparation.",
                NotificationType.REFUND_AUTHORIZED,
                "/orders/" + order.getId()
        );

        financialJournalService.notifyFinanceAndAdmins(
                Set.of(Role.ROLE_FINANCIAL_MANAGER),
                NotificationType.REFUND_AUTHORIZED,
                "Nouvelle demande de remboursement",
                "L'administrateur a autorisé le remboursement de " + saved.getAmount().toPlainString()
                        + " FCFA pour la commande " + order.getOrderNumber() + ".",
                "/finance?tab=refunds"
        );

        return saved;
    }

    @Transactional
    public RefundDto prepareRefund(Long refundId, User manager) {
        Refund refund = refundRepository.findByIdForUpdate(refundId)
                .orElseThrow(() -> new IllegalArgumentException("Remboursement introuvable."));

        if (refund.getStatus() != RefundStatus.AUTHORIZED) {
            throw new IllegalStateException("Seul un remboursement autorisé par l'administrateur peut être préparé (statut actuel : " + refund.getStatus() + ").");
        }

        refund.setStatus(RefundStatus.PREPARED);
        refund.setPreparedById(manager.getId());
        refund.setPreparedByName(manager.getFullName());
        refund.setPreparedAt(LocalDateTime.now());
        Refund saved = refundRepository.save(refund);

        financialJournalService.recordOperation(
                FinancialOperationType.REFUND_PREPARED,
                saved.getAmount(),
                saved.getOrder(),
                saved.getPayment(),
                manager,
                "PREPARED",
                null,
                "Remboursement préparé pour exécution sur Wave Business — Commande " + saved.getOrderNumber(),
                saved.getReason(),
                null
        );

        return RefundDto.fromEntity(saved);
    }

    @Transactional
    public RefundDto completeManualRefund(Long refundId, CompleteRefundRequest request, User operator) {
        if (!request.isRefundVerified()) {
            throw new IllegalArgumentException("Le statut Remboursé ne peut être attribué qu'après vérification du remboursement réel sur Wave Business.");
        }

        Refund refund = refundRepository.findByIdForUpdate(refundId)
                .orElseThrow(() -> new IllegalArgumentException("Remboursement introuvable."));

        if (refund.getStatus() == RefundStatus.COMPLETED) {
            throw new IllegalStateException("Ce remboursement a déjà été marqué comme effectué.");
        }
        if (refund.getStatus() != RefundStatus.AUTHORIZED && refund.getStatus() != RefundStatus.PREPARED) {
            throw new IllegalStateException("Ce remboursement n'est pas autorisé pour exécution (statut : " + refund.getStatus() + ").");
        }

        Order order = orderRepository.findByIdForUpdate(refund.getOrder().getId())
                .orElseThrow(() -> new IllegalStateException("Commande associée introuvable."));
        Payment payment = paymentRepository.findByOrderIdForUpdate(order.getId())
                .orElseThrow(() -> new IllegalStateException("Paiement initial introuvable."));

        if (request.getAmount().compareTo(payment.getAmount()) > 0) {
            throw new IllegalArgumentException("Le montant remboursé ne peut pas dépasser le montant payé initialement (" + payment.getAmount() + " FCFA).");
        }

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime refundDate = request.getRefundDate() != null ? request.getRefundDate() : now;
        String finalReason = (request.getReason() != null && !request.getReason().isBlank())
                ? request.getReason().trim()
                : refund.getReason();

        refund.setAmount(request.getAmount());
        refund.setWaveRefundReference(request.getWaveRefundReference().trim());
        refund.setRefundDate(refundDate);
        refund.setReason(finalReason);
        refund.setProofImageUrl(request.getProofImageUrl());
        refund.setOperatorUserId(operator.getId());
        refund.setOperatorName(operator.getFullName());
        refund.setNotes(request.getNotes());
        refund.setStatus(RefundStatus.COMPLETED);
        refund.setCompletedAt(now);
        Refund saved = refundRepository.save(refund);

        payment.setStatus(PaymentStatus.REFUNDED);
        payment.setEscrowStatus(EscrowStatus.REFUNDED_TO_BUYER);
        payment.setPayoutStatus(PayoutStatus.NONE);
        paymentRepository.save(payment);

        if (order.getStatus() != OrderStatus.CANCELLED && OrderStateMachine.canTransition(order.getStatus(), OrderStatus.CANCELLED)) {
            order.setStatus(OrderStatus.CANCELLED);
            orderRepository.save(order);
        }

        if (order.getProduct() != null && order.getProduct().getStatus() == ProductStatus.SOLD) {
            Product product = order.getProduct();
            product.setStatus(ProductStatus.ACTIVE);
            productRepository.save(product);
        }

        ledgerService.recordRefund(order, payment.getTransactionReference(), saved.getAmount());

        financialJournalService.recordOperation(
                FinancialOperationType.REFUND_COMPLETED,
                saved.getAmount(),
                order,
                payment,
                operator,
                "REFUNDED",
                saved.getWaveRefundReference(),
                "Remboursement manuel Wave Business confirmé — Commande " + order.getOrderNumber(),
                finalReason,
                null
        );

        adminService.logAdminAction(
                operator,
                "FINANCE_REFUND_COMPLETED",
                "REFUND",
                String.valueOf(saved.getId()),
                "Remboursement effectué pour " + order.getOrderNumber() + " : " + saved.getAmount()
                        + " FCFA (Réf Wave " + saved.getWaveRefundReference() + ")"
        );

        notificationService.createNotification(
                order.getBuyer(),
                "Remboursement effectué",
                "Votre remboursement de " + saved.getAmount().toPlainString() + " FCFA pour la commande "
                        + order.getOrderNumber() + " a été effectué sur Wave (Réf. " + saved.getWaveRefundReference() + ").",
                NotificationType.REFUND_COMPLETED,
                "/orders/" + order.getId()
        );

        notificationService.createNotification(
                order.getSeller(),
                "Commande remboursée à l'acheteur",
                "La commande " + order.getOrderNumber() + " a été remboursée à l'acheteur suite à la décision administrative.",
                NotificationType.REFUND_COMPLETED,
                "/orders/" + order.getId()
        );

        return RefundDto.fromEntity(saved);
    }

    @Transactional(readOnly = true)
    public Page<RefundDto> listRefunds(RefundStatus status, Pageable pageable) {
        if (status != null) {
            return refundRepository.findByStatusOrderByCreatedAtDesc(status, pageable)
                    .map(RefundDto::fromEntity);
        }
        return refundRepository.findAllByOrderByCreatedAtDesc(pageable)
                .map(RefundDto::fromEntity);
    }
}
