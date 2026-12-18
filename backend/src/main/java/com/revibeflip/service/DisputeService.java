package com.revibeflip.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.finance.FinanceDtos.*;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.*;
import com.revibeflip.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

/**
 * Service de gestion des litiges acheteurs, blocage des reversements et arbitrage administrateur historisé.
 */
@Service
@RequiredArgsConstructor
public class DisputeService {

    private static final Set<DisputeStatus> ACTIVE_STATUSES = Set.of(
            DisputeStatus.OPEN,
            DisputeStatus.UNDER_REVIEW,
            DisputeStatus.INFO_REQUESTED
    );

    private static final Set<OrderStatus> DISPUTABLE_ORDER_STATUSES = Set.of(
            OrderStatus.PAID_ESCROW_LOCKED,
            OrderStatus.SHIPPED,
            OrderStatus.DELIVERED
    );

    private final DisputeRepository disputeRepository;
    private final DisputeHistoryRepository disputeHistoryRepository;
    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final DeliveryRepository deliveryRepository;
    private final SellerPayoutRepository sellerPayoutRepository;
    private final SellerPayoutService sellerPayoutService;
    private final RefundService refundService;
    private final PaymentService paymentService;
    private final FinancialJournalService financialJournalService;
    private final NotificationService notificationService;
    private final AdminService adminService;
    private final ObjectMapper objectMapper;

    @Transactional
    public DisputeDto openDispute(Long orderId, OpenDisputeRequest request, User buyer) {
        Order order = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Commande introuvable."));

        if (buyer == null || order.getBuyer() == null || !order.getBuyer().getId().equals(buyer.getId())) {
            throw new AccessDeniedException("Seul l'acheteur de la commande peut ouvrir un litige.");
        }

        if (!DISPUTABLE_ORDER_STATUSES.contains(order.getStatus())) {
            throw new IllegalStateException("Impossible d'ouvrir un litige sur une commande au statut : " + order.getStatus() + ".");
        }

        if (disputeRepository.existsByOrderIdAndStatusIn(order.getId(), ACTIVE_STATUSES)) {
            throw new IllegalStateException("Un litige est déjà ouvert pour cette commande.");
        }

        Payment payment = paymentRepository.findByOrderId(order.getId())
                .orElseThrow(() -> new IllegalStateException("Aucun paiement associé à cette commande."));

        if (payment.getStatus() != PaymentStatus.SUCCESS) {
            throw new IllegalStateException("Un litige financier ne peut être ouvert que sur une commande au paiement confirmé.");
        }

        OrderStateMachine.validateTransition(order.getStatus(), OrderStatus.DISPUTED);
        order.setStatus(OrderStatus.DISPUTED);
        orderRepository.save(order);

        sellerPayoutRepository.findByOrderIdForUpdate(order.getId()).ifPresent(payout -> {
            if (payout.getStatus() != PayoutStatus.COMPLETED) {
                payout.setBlockedByDispute(true);
                sellerPayoutRepository.save(payout);
            }
        });

        LocalDateTime now = LocalDateTime.now();
        Dispute dispute = Dispute.builder()
                .order(order)
                .payment(payment)
                .openedBy(buyer)
                .seller(order.getSeller())
                .orderNumber(order.getOrderNumber())
                .disputedAmount(payment.getAmount())
                .reason(request.getReason())
                .description(request.getDescription().trim())
                .proofUrlsJson(toJson(request.getProofUrls()))
                .status(DisputeStatus.OPEN)
                .createdAt(now)
                .updatedAt(now)
                .build();

        Dispute saved = disputeRepository.save(dispute);

        recordHistory(
                saved,
                DisputeDecisionType.OPENED,
                buyer,
                request.getReason().getLabel() + " — " + request.getDescription().trim(),
                firstOrNull(request.getProofUrls()),
                null,
                DisputeStatus.OPEN
        );

        financialJournalService.recordOperation(
                FinancialOperationType.DISPUTE_OPENED,
                saved.getDisputedAmount(),
                order,
                payment,
                buyer,
                DisputeStatus.OPEN.name(),
                payment.getWaveTransactionReference(),
                "Litige ouvert (" + request.getReason().getLabel() + ") sur commande " + order.getOrderNumber(),
                request.getDescription().trim(),
                null
        );

        notificationService.createNotification(
                buyer,
                "Litige ouvert",
                "Votre litige pour la commande " + order.getOrderNumber() + " a bien été enregistré. Le reversement au vendeur est suspendu pendant l'analyse.",
                NotificationType.DISPUTE_OPENED,
                "/orders/" + order.getId()
        );

        notificationService.createNotification(
                order.getSeller(),
                "Litige ouvert sur une vente",
                "L'acheteur a ouvert un litige pour la commande " + order.getOrderNumber() + " (" + request.getReason().getLabel() + "). Le reversement est temporairement bloqué.",
                NotificationType.DISPUTE_OPENED,
                "/orders/" + order.getId()
        );

        financialJournalService.notifyFinanceAndAdmins(
                Set.of(Role.ROLE_FINANCIAL_MANAGER, Role.ROLE_ADMIN),
                NotificationType.DISPUTE_OPENED,
                "Nouveau litige à traiter",
                "Litige ouvert sur la commande " + order.getOrderNumber() + " (" + request.getReason().getLabel() + ", " + saved.getDisputedAmount().toPlainString() + " FCFA).",
                "/finance?tab=disputes"
        );

        return toDto(saved);
    }

    @Transactional
    public DisputeDto submitAdditionalInfo(Long disputeId, SubmitDisputeInfoRequest request, User buyer) {
        Dispute dispute = disputeRepository.findByIdForUpdate(disputeId)
                .orElseThrow(() -> new IllegalArgumentException("Litige introuvable."));

        if (buyer == null || !dispute.getOpenedBy().getId().equals(buyer.getId())) {
            throw new AccessDeniedException("Seul l'acheteur ayant ouvert ce litige peut compléter le dossier.");
        }

        if (dispute.getStatus().isTerminal()) {
            throw new IllegalStateException("Ce litige est déjà clôturé.");
        }

        DisputeStatus prevStatus = dispute.getStatus();
        dispute.setBuyerAdditionalInfo(request.getAdditionalInfo().trim());
        dispute.setBuyerAdditionalProofUrlsJson(toJson(request.getProofUrls()));
        dispute.setStatus(DisputeStatus.UNDER_REVIEW);
        Dispute saved = disputeRepository.save(dispute);

        recordHistory(
                saved,
                DisputeDecisionType.BUYER_INFO_SUBMITTED,
                buyer,
                request.getAdditionalInfo().trim(),
                firstOrNull(request.getProofUrls()),
                prevStatus,
                DisputeStatus.UNDER_REVIEW
        );

        financialJournalService.notifyFinanceAndAdmins(
                Set.of(Role.ROLE_FINANCIAL_MANAGER, Role.ROLE_ADMIN),
                NotificationType.DISPUTE_UPDATED,
                "Complément d'information litige",
                "L'acheteur a fourni des éléments complémentaires pour le litige de la commande " + saved.getOrderNumber() + ".",
                "/finance?tab=disputes"
        );

        return toDto(saved);
    }

    @Transactional
    public DisputeDto decideDispute(Long disputeId, DisputeDecisionRequest request, User admin) {
        if (admin == null || admin.getRole() != Role.ROLE_ADMIN) {
            throw new AccessDeniedException("Seul un administrateur peut arbitrer et prendre une décision définitive sur un litige.");
        }

        Dispute dispute = disputeRepository.findByIdForUpdate(disputeId)
                .orElseThrow(() -> new IllegalArgumentException("Litige introuvable."));

        if (dispute.getStatus().isTerminal()) {
            throw new IllegalStateException("Une décision finale a déjà été prise sur ce litige (" + dispute.getStatus().getLabel() + ").");
        }

        Order order = orderRepository.findByIdForUpdate(dispute.getOrder().getId())
                .orElseThrow(() -> new IllegalStateException("Commande associée introuvable."));
        Payment payment = paymentRepository.findByOrderIdForUpdate(order.getId())
                .orElseThrow(() -> new IllegalStateException("Paiement associé introuvable."));

        DisputeStatus previousStatus = dispute.getStatus();
        String justification = request.getJustification().trim();
        LocalDateTime now = LocalDateTime.now();

        dispute.setAdminDecision(request.getDecision());
        dispute.setDecisionJustification(justification);
        dispute.setDecidedById(admin.getId());
        dispute.setDecidedByName(admin.getFullName());
        dispute.setDecidedAt(now);

        switch (request.getDecision()) {
            case REQUEST_INFO -> {
                dispute.setRequestedInfoMessage(justification);
                dispute.setStatus(DisputeStatus.INFO_REQUESTED);
                disputeRepository.save(dispute);

                notificationService.createNotification(
                        dispute.getOpenedBy(),
                        "Informations demandées sur votre litige",
                        "Concernant la commande " + order.getOrderNumber() + " : " + justification,
                        NotificationType.DISPUTE_UPDATED,
                        "/orders/" + order.getId()
                );
            }
            case AUTHORIZE_PAYOUT -> {
                dispute.setStatus(DisputeStatus.RESOLVED_PAYOUT_AUTHORIZED);
                disputeRepository.saveAndFlush(dispute);

                sellerPayoutRepository.findByOrderIdForUpdate(order.getId()).ifPresent(p -> {
                    p.setBlockedByDispute(false);
                    sellerPayoutRepository.save(p);
                });

                if (order.getStatus() == OrderStatus.DISPUTED
                        && OrderStateMachine.canTransition(OrderStatus.DISPUTED, OrderStatus.DELIVERED)) {
                    order.setStatus(OrderStatus.DELIVERED);
                    orderRepository.saveAndFlush(order);
                }

                if (payment.getProviderMode() == PaymentProviderMode.WAVE_MANUAL) {
                    sellerPayoutService.createPayoutRequestOnReceiptConfirmed(order);
                } else {
                    if (order.getStatus() == OrderStatus.DISPUTED && OrderStateMachine.canTransition(OrderStatus.DISPUTED, OrderStatus.DELIVERED)) {
                        order.setStatus(OrderStatus.DELIVERED);
                        orderRepository.saveAndFlush(order);
                    }
                    paymentService.releaseFundsToSeller(order.getId());
                }

                notificationService.createNotification(
                        dispute.getOpenedBy(),
                        "Litige résolu — Reversement autorisé",
                        "L'administrateur a tranché en faveur du reversement au vendeur pour la commande "
                                + order.getOrderNumber() + ". Motif : " + justification,
                        NotificationType.DISPUTE_RESOLVED,
                        "/orders/" + order.getId()
                );
                notificationService.createNotification(
                        order.getSeller(),
                        "Litige résolu en votre faveur",
                        "Le reversement de la commande " + order.getOrderNumber() + " est débloqué et en cours de traitement.",
                        NotificationType.DISPUTE_RESOLVED,
                        "/orders/" + order.getId()
                );
            }
            case AUTHORIZE_REFUND -> {
                dispute.setStatus(DisputeStatus.RESOLVED_REFUND_AUTHORIZED);
                disputeRepository.saveAndFlush(dispute);

                if (order.getStatus() != OrderStatus.CANCELLED && OrderStateMachine.canTransition(order.getStatus(), OrderStatus.CANCELLED)) {
                    order.setStatus(OrderStatus.CANCELLED);
                    orderRepository.save(order);
                }

                refundService.createAuthorizedRefundForOrder(order, payment, dispute, justification, admin);

                notificationService.createNotification(
                        order.getSeller(),
                        "Litige résolu — Remboursement autorisé",
                        "L'administrateur a autorisé le remboursement à l'acheteur pour la commande "
                                + order.getOrderNumber() + ". Motif : " + justification,
                        NotificationType.DISPUTE_RESOLVED,
                        "/orders/" + order.getId()
                );
            }
            case REJECT_CLAIM -> {
                dispute.setStatus(DisputeStatus.REJECTED);
                disputeRepository.saveAndFlush(dispute);

                OrderStatus restoredStatus = determineRestoredOrderStatus(order);
                if (order.getStatus() == OrderStatus.DISPUTED && OrderStateMachine.canTransition(OrderStatus.DISPUTED, restoredStatus)) {
                    order.setStatus(restoredStatus);
                    orderRepository.save(order);
                }

                sellerPayoutRepository.findByOrderIdForUpdate(order.getId()).ifPresent(p -> {
                    p.setBlockedByDispute(false);
                    sellerPayoutRepository.save(p);
                });

                notificationService.createNotification(
                        dispute.getOpenedBy(),
                        "Réclamation rejetée",
                        "Votre réclamation pour la commande " + order.getOrderNumber() + " a été rejetée : " + justification,
                        NotificationType.DISPUTE_RESOLVED,
                        "/orders/" + order.getId()
                );
                notificationService.createNotification(
                        order.getSeller(),
                        "Litige clôturé (réclamation rejetée)",
                        "La réclamation sur la commande " + order.getOrderNumber() + " a été rejetée par l'administrateur.",
                        NotificationType.DISPUTE_RESOLVED,
                        "/orders/" + order.getId()
                );
            }
            default -> throw new IllegalArgumentException("Décision d'arbitrage non supportée : " + request.getDecision());
        }

        recordHistory(
                dispute,
                request.getDecision(),
                admin,
                justification,
                null,
                previousStatus,
                dispute.getStatus()
        );

        financialJournalService.recordOperation(
                FinancialOperationType.DISPUTE_DECISION,
                dispute.getDisputedAmount(),
                order,
                payment,
                admin,
                dispute.getStatus().name(),
                payment.getWaveTransactionReference(),
                "Décision administrateur sur litige (" + request.getDecision().getLabel() + ") — Commande " + order.getOrderNumber(),
                justification,
                null
        );

        adminService.logAdminAction(
                admin,
                "FINANCE_DISPUTE_DECISION",
                "DISPUTE",
                String.valueOf(dispute.getId()),
                request.getDecision().name() + " sur " + order.getOrderNumber() + " : " + justification
        );

        financialJournalService.notifyFinanceAndAdmins(
                Set.of(Role.ROLE_FINANCIAL_MANAGER),
                NotificationType.DISPUTE_RESOLVED,
                "Décision administrateur sur litige",
                "Décision (" + request.getDecision().getLabel() + ") rendue sur le litige de la commande " + order.getOrderNumber() + ".",
                "/finance?tab=disputes"
        );

        return toDto(dispute);
    }

    @Transactional(readOnly = true)
    public Page<DisputeDto> listDisputes(DisputeStatus status, Pageable pageable) {
        Page<Dispute> page = (status != null)
                ? disputeRepository.findByStatusOrderByCreatedAtDesc(status, pageable)
                : disputeRepository.findAllByOrderByCreatedAtDesc(pageable);
        return page.map(this::toDto);
    }

    @Transactional(readOnly = true)
    public List<DisputeDto> getOrderDisputes(Long orderId, User requester) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Commande introuvable."));

        boolean isStaff = requester != null && (requester.getRole() == Role.ROLE_ADMIN || requester.getRole() == Role.ROLE_FINANCIAL_MANAGER);
        boolean isParty = requester != null && (order.getBuyer().getId().equals(requester.getId()) || order.getSeller().getId().equals(requester.getId()));
        if (!isStaff && !isParty) {
            throw new AccessDeniedException("Accès refusé aux litiges de cette commande.");
        }
        return disputeRepository.findByOrderIdOrderByCreatedAtDesc(orderId).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public DisputeDto getDisputeDetail(Long disputeId, User requester) {
        Dispute d = disputeRepository.findById(disputeId)
                .orElseThrow(() -> new IllegalArgumentException("Litige introuvable."));

        boolean isStaff = requester != null && (requester.getRole() == Role.ROLE_ADMIN || requester.getRole() == Role.ROLE_FINANCIAL_MANAGER);
        boolean isParty = requester != null && (d.getOpenedBy().getId().equals(requester.getId()) || d.getSeller().getId().equals(requester.getId()));
        if (!isStaff && !isParty) {
            throw new AccessDeniedException("Accès refusé à ce dossier de litige.");
        }
        return toDto(d);
    }

    private OrderStatus determineRestoredOrderStatus(Order order) {
        return deliveryRepository.findByOrderId(order.getId())
                .map(d -> {
                    if (d.getDeliveredAt() != null || d.getStatus() == DeliveryStatus.DELIVERED) {
                        return OrderStatus.DELIVERED;
                    }
                    if (d.getStatus() == DeliveryStatus.IN_TRANSIT) {
                        return OrderStatus.SHIPPED;
                    }
                    return OrderStatus.PAID_ESCROW_LOCKED;
                })
                .orElse(OrderStatus.PAID_ESCROW_LOCKED);
    }

    private void recordHistory(
            Dispute dispute,
            DisputeDecisionType actionType,
            User actor,
            String comment,
            String attachmentUrl,
            DisputeStatus previousStatus,
            DisputeStatus newStatus
    ) {
        disputeHistoryRepository.save(DisputeHistory.builder()
                .dispute(dispute)
                .actionType(actionType)
                .actorUserId(actor != null ? actor.getId() : null)
                .actorName(actor != null ? actor.getFullName() : "Système")
                .actorRole(actor != null && actor.getRole() != null ? actor.getRole().name() : "SYSTEM")
                .comment(comment)
                .attachmentUrl(attachmentUrl)
                .previousStatus(previousStatus)
                .newStatus(newStatus)
                .createdAt(LocalDateTime.now())
                .build());
    }

    private DisputeDto toDto(Dispute d) {
        String productTitle = d.getOrder() != null && d.getOrder().getProduct() != null
                ? d.getOrder().getProduct().getTitle()
                : d.getOrderNumber();
        List<DisputeHistoryDto> history = disputeHistoryRepository.findByDisputeIdOrderByCreatedAtAsc(d.getId())
                .stream()
                .map(DisputeHistoryDto::fromEntity)
                .toList();

        return DisputeDto.builder()
                .id(d.getId())
                .orderId(d.getOrder() != null ? d.getOrder().getId() : null)
                .orderNumber(d.getOrderNumber())
                .productTitle(productTitle)
                .paymentId(d.getPayment() != null ? d.getPayment().getId() : null)
                .buyerId(d.getOpenedBy() != null ? d.getOpenedBy().getId() : null)
                .buyerName(d.getOpenedBy() != null ? d.getOpenedBy().getFullName() : null)
                .buyerPhone(d.getOpenedBy() != null ? d.getOpenedBy().getPhone() : null)
                .sellerId(d.getSeller() != null ? d.getSeller().getId() : null)
                .sellerName(d.getSeller() != null ? d.getSeller().getFullName() : null)
                .sellerPhone(d.getSeller() != null ? d.getSeller().getPhone() : null)
                .disputedAmount(d.getDisputedAmount())
                .reason(d.getReason().name())
                .reasonLabel(d.getReason().getLabel())
                .description(d.getDescription())
                .proofUrls(fromJson(d.getProofUrlsJson()))
                .status(d.getStatus().name())
                .statusLabel(d.getStatus().getLabel())
                .requestedInfoMessage(d.getRequestedInfoMessage())
                .buyerAdditionalInfo(d.getBuyerAdditionalInfo())
                .buyerAdditionalProofUrls(fromJson(d.getBuyerAdditionalProofUrlsJson()))
                .adminDecision(d.getAdminDecision() != null ? d.getAdminDecision().name() : null)
                .decisionJustification(d.getDecisionJustification())
                .decidedById(d.getDecidedById())
                .decidedByName(d.getDecidedByName())
                .decidedAt(d.getDecidedAt())
                .createdAt(d.getCreatedAt())
                .updatedAt(d.getUpdatedAt())
                .history(history)
                .build();
    }

    private String toJson(List<String> urls) {
        if (urls == null || urls.isEmpty()) return null;
        try {
            return objectMapper.writeValueAsString(urls);
        } catch (Exception e) {
            return null;
        }
    }

    private List<String> fromJson(String json) {
        if (json == null || json.isBlank()) return Collections.emptyList();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return Collections.emptyList();
        }
    }

    private String firstOrNull(List<String> list) {
        return (list != null && !list.isEmpty()) ? list.get(0) : null;
    }
}
