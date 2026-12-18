package com.revibeflip.service;

import com.revibeflip.dto.finance.FinanceDtos.*;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.*;
import com.revibeflip.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Tableau de bord financier temps réel, suivi des fonds par commande et analyse des commissions RevibeFlip.
 */
@Service
@RequiredArgsConstructor
public class FinanceDashboardService {

    private static final Set<DisputeStatus> OPEN_DISPUTE_STATUSES = Set.of(
            DisputeStatus.OPEN,
            DisputeStatus.UNDER_REVIEW,
            DisputeStatus.INFO_REQUESTED
    );

    private static final String ACCOUNTING_NOTICE =
            "Suivi comptable interne RevibeFlip uniquement : le statut « En attente » ne bloque pas techniquement l'argent sur Wave Business. "
            + "La conservation des fonds pour le compte des vendeurs doit être validée contractuellement et réglementairement avant exploitation réelle.";

    private final PaymentRepository paymentRepository;
    private final OrderRepository orderRepository;
    private final SellerPayoutRepository sellerPayoutRepository;
    private final DisputeRepository disputeRepository;
    private final RefundRepository refundRepository;
    private final ReconciliationAnomalyRepository anomalyRepository;
    private final PlatformSettingRepository platformSettingRepository;
    private final AdminService adminService;

    @Transactional(readOnly = true)
    public FinanceDashboardDto getDashboardSummary() {
        List<Payment> allPayments = paymentRepository.findAllByOrderByCreatedAtDesc();
        List<Order> allOrders = orderRepository.findAll();
        List<SellerPayout> allPayouts = sellerPayoutRepository.findAllByOrderByCreatedAtDesc();
        List<Dispute> allDisputes = disputeRepository.findAll();
        List<Refund> allRefunds = refundRepository.findAllByOrderByCreatedAtDesc();

        BigDecimal confirmedTotal = BigDecimal.ZERO;
        long totalTxCount = 0;
        long pendingVerifCount = 0;
        BigDecimal pendingVerifAmount = BigDecimal.ZERO;
        long fundsVerifiedCount = 0;
        BigDecimal fundsVerifiedAmount = BigDecimal.ZERO;
        long infoReqCount = 0;

        for (Payment p : allPayments) {
            if (p.getStatus() == PaymentStatus.SUCCESS || p.getStatus() == PaymentStatus.REFUNDED) {
                confirmedTotal = confirmedTotal.add(safe(p.getAmount()));
                totalTxCount++;
            } else if (p.getStatus() == PaymentStatus.PENDING_VERIFICATION) {
                pendingVerifCount++;
                pendingVerifAmount = pendingVerifAmount.add(safe(p.getAmount()));
                totalTxCount++;
            } else if (p.getStatus() == PaymentStatus.FUNDS_VERIFIED) {
                fundsVerifiedCount++;
                fundsVerifiedAmount = fundsVerifiedAmount.add(safe(p.getCollectedAmount() != null ? p.getCollectedAmount() : p.getAmount()));
                totalTxCount++;
            } else if (p.getStatus() == PaymentStatus.INFO_REQUESTED) {
                infoReqCount++;
                pendingVerifAmount = pendingVerifAmount.add(safe(p.getAmount()));
                totalTxCount++;
            }
        }

        BigDecimal undeliveredFunds = BigDecimal.ZERO;
        long undeliveredCount = 0;
        BigDecimal deliveredPendingConfirmation = BigDecimal.ZERO;

        BigDecimal generatedCommissions = BigDecimal.ZERO;
        BigDecimal realizedCommissions = BigDecimal.ZERO;
        BigDecimal disputedOrRefundedCommissions = BigDecimal.ZERO;

        for (Order o : allOrders) {
            OrderStatus st = o.getStatus();
            if (st == OrderStatus.PAID_ESCROW_LOCKED || st == OrderStatus.SHIPPED) {
                undeliveredFunds = undeliveredFunds.add(safe(o.getTotalAmount()));
                undeliveredCount++;
            } else if (st == OrderStatus.DELIVERED) {
                undeliveredFunds = undeliveredFunds.add(safe(o.getTotalAmount()));
                deliveredPendingConfirmation = deliveredPendingConfirmation.add(safe(o.getTotalAmount()));
                undeliveredCount++;
            }

            boolean wasPaid = st == OrderStatus.PAID_ESCROW_LOCKED
                    || st == OrderStatus.SHIPPED
                    || st == OrderStatus.DELIVERED
                    || st == OrderStatus.COMPLETED
                    || st == OrderStatus.DISPUTED;

            if (wasPaid) {
                generatedCommissions = generatedCommissions.add(safe(o.getPlatformCommission()));
            }
            if (st == OrderStatus.COMPLETED) {
                realizedCommissions = realizedCommissions.add(safe(o.getPlatformCommission()));
            } else if (st == OrderStatus.DISPUTED || st == OrderStatus.CANCELLED) {
                Optional<Payment> payOpt = allPayments.stream()
                        .filter(p -> p.getOrder() != null && p.getOrder().getId().equals(o.getId()))
                        .findFirst();
                if (payOpt.isPresent() && (payOpt.get().getStatus() == PaymentStatus.SUCCESS || payOpt.get().getStatus() == PaymentStatus.REFUNDED)) {
                    disputedOrRefundedCommissions = disputedOrRefundedCommissions.add(safe(o.getPlatformCommission()));
                }
            }
        }

        BigDecimal dueToSellers = BigDecimal.ZERO;
        long pendingPayoutCount = 0;
        BigDecimal completedPayouts = BigDecimal.ZERO;
        long completedPayoutCount = 0;

        for (SellerPayout sp : allPayouts) {
            if (sp.getStatus() == PayoutStatus.PENDING || sp.getStatus() == PayoutStatus.PROCESSING || sp.getStatus() == PayoutStatus.MANUAL_REQUIRED) {
                dueToSellers = dueToSellers.add(safe(sp.getNetAmount()));
                pendingPayoutCount++;
            } else if (sp.getStatus() == PayoutStatus.COMPLETED) {
                completedPayouts = completedPayouts.add(safe(sp.getAmountSent() != null ? sp.getAmountSent() : sp.getNetAmount()));
                completedPayoutCount++;
            }
        }

        // Inclure aussi les commandes payées non encore clôturées ou confirmées sans entrée SellerPayout complète
        for (Payment p : allPayments) {
            if (p.getStatus() == PaymentStatus.SUCCESS
                    && p.getEscrowStatus() == EscrowStatus.RELEASED_TO_SELLER
                    && p.getPayoutStatus() == PayoutStatus.COMPLETED
                    && allPayouts.stream().noneMatch(sp -> sp.getOrder() != null && p.getOrder() != null && sp.getOrder().getId().equals(p.getOrder().getId()))) {
                completedPayouts = completedPayouts.add(safe(p.getOrder().getSellerPayout()));
                completedPayoutCount++;
            }
        }

        BigDecimal refundedTotal = BigDecimal.ZERO;
        long refundsCompleted = 0;
        long pendingRefunds = 0;
        for (Refund r : allRefunds) {
            if (r.getStatus() == RefundStatus.COMPLETED) {
                refundedTotal = refundedTotal.add(safe(r.getAmount()));
                refundsCompleted++;
            } else if (r.getStatus() == RefundStatus.AUTHORIZED || r.getStatus() == RefundStatus.PREPARED) {
                pendingRefunds++;
            }
        }

        BigDecimal disputedTotal = BigDecimal.ZERO;
        long openDisputes = 0;
        for (Dispute d : allDisputes) {
            if (OPEN_DISPUTE_STATUSES.contains(d.getStatus())) {
                openDisputes++;
                disputedTotal = disputedTotal.add(safe(d.getDisputedAmount()));
            }
        }

        long openAnomalies = anomalyRepository.countByStatus(AnomalyStatus.OPEN);

        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc().orElse(null);
        BigDecimal waveReported = setting != null ? setting.getWaveBusinessReportedBalance() : null;
        BigDecimal revibeNetPosition = confirmedTotal.subtract(completedPayouts).subtract(refundedTotal);
        BigDecimal gap = waveReported != null ? waveReported.subtract(revibeNetPosition) : null;

        return FinanceDashboardDto.builder()
                .confirmedPaymentsTotal(confirmedTotal)
                .totalTransactionsCount(totalTxCount)
                .pendingVerificationCount(pendingVerifCount)
                .pendingVerificationAmount(pendingVerifAmount)
                .fundsVerifiedCount(fundsVerifiedCount)
                .fundsVerifiedAmount(fundsVerifiedAmount)
                .infoRequestedCount(infoReqCount)
                .undeliveredOrdersFunds(undeliveredFunds)
                .undeliveredOrdersCount(undeliveredCount)
                .deliveredPendingConfirmationFunds(deliveredPendingConfirmation)
                .dueToSellersAmount(dueToSellers)
                .pendingPayoutsCount(pendingPayoutCount)
                .completedPayoutsAmount(completedPayouts)
                .completedPayoutsCount(completedPayoutCount)
                .generatedCommissionsAmount(generatedCommissions)
                .realizedCommissionsAmount(realizedCommissions)
                .disputedOrRefundedCommissionsAmount(disputedOrRefundedCommissions)
                .refundedAmount(refundedTotal)
                .refundsCompletedCount(refundsCompleted)
                .pendingRefundsCount(pendingRefunds)
                .disputedAmount(disputedTotal)
                .openDisputesCount(openDisputes)
                .openReconciliationAnomaliesCount(openAnomalies)
                .revibeTrackedNetPosition(revibeNetPosition)
                .waveBusinessReportedBalance(waveReported)
                .waveBalanceUpdatedAt(setting != null ? setting.getWaveBalanceUpdatedAt() : null)
                .waveBalanceUpdatedBy(setting != null ? setting.getWaveBalanceUpdatedBy() : null)
                .balanceGap(gap)
                .accountingNotice(ACCOUNTING_NOTICE)
                .currentCommissionRate(setting != null && setting.getCommissionRate() != null ? setting.getCommissionRate() : new BigDecimal("20.00"))
                .currentValidationFeeRate(setting != null && setting.getValidationFeeRate() != null ? setting.getValidationFeeRate() : new BigDecimal("1.00"))
                .build();
    }

    @Transactional
    public FinanceDashboardDto updateWaveReportedBalance(UpdateWaveBalanceRequest request, User actor) {
        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc()
                .orElseGet(() -> PlatformSetting.builder().build());

        setting.setWaveBusinessReportedBalance(request.getWaveReportedBalance());
        setting.setWaveBalanceUpdatedAt(LocalDateTime.now());
        setting.setWaveBalanceUpdatedBy(actor.getFullName());
        platformSettingRepository.save(setting);

        adminService.logAdminAction(
                actor,
                "FINANCE_WAVE_BALANCE_SNAPSHOT",
                "PLATFORM_SETTING",
                String.valueOf(setting.getId()),
                "Solde réel Wave Business saisi : " + request.getWaveReportedBalance() + " FCFA"
                        + (request.getNotes() != null && !request.getNotes().isBlank() ? " (" + request.getNotes() + ")" : "")
        );

        return getDashboardSummary();
    }

    @Transactional(readOnly = true)
    public List<OrderFundTrackingDto> getOrderFundTracking(String stageFilter) {
        List<Order> orders = orderRepository.findAll();
        orders.sort(Comparator.comparing(Order::getCreatedAt).reversed());

        Map<Long, Payment> paymentsByOrderId = new HashMap<>();
        for (Payment p : paymentRepository.findAllByOrderByCreatedAtDesc()) {
            if (p.getOrder() != null) paymentsByOrderId.putIfAbsent(p.getOrder().getId(), p);
        }

        Map<Long, Refund> refundsByOrderId = new HashMap<>();
        for (Refund r : refundRepository.findAllByOrderByCreatedAtDesc()) {
            if (r.getOrder() != null) refundsByOrderId.putIfAbsent(r.getOrder().getId(), r);
        }

        Set<Long> openDisputeOrderIds = new HashSet<>();
        for (Dispute d : disputeRepository.findAll()) {
            if (OPEN_DISPUTE_STATUSES.contains(d.getStatus()) && d.getOrder() != null) {
                openDisputeOrderIds.add(d.getOrder().getId());
            }
        }

        List<OrderFundTrackingDto> result = new ArrayList<>();
        for (Order o : orders) {
            Payment p = paymentsByOrderId.get(o.getId());
            if (p == null) continue;

            Refund r = refundsByOrderId.get(o.getId());
            boolean hasDispute = openDisputeOrderIds.contains(o.getId()) || o.getStatus() == OrderStatus.DISPUTED;

            String stage;
            String stageLabel;
            if (p.getStatus() == PaymentStatus.REFUNDED || (r != null && r.getStatus() == RefundStatus.COMPLETED)) {
                stage = "REFUNDED";
                stageLabel = "Remboursé à l'acheteur";
            } else if (hasDispute) {
                stage = "DISPUTED";
                stageLabel = "Bloqué — Litige en cours";
            } else if (p.getStatus() == PaymentStatus.FUNDS_VERIFIED) {
                stage = "FUNDS_VERIFIED";
                stageLabel = "Fonds récupérés sur Wave — En attente validation finale";
            } else if (p.getStatus() == PaymentStatus.PENDING_VERIFICATION || p.getStatus() == PaymentStatus.INFO_REQUESTED) {
                stage = "PENDING_VERIFICATION";
                stageLabel = "Paiement en attente de vérification Wave";
            } else if (p.getStatus() == PaymentStatus.SUCCESS && p.getEscrowStatus() == EscrowStatus.RELEASED_TO_SELLER) {
                stage = "PAYOUT_COMPLETED";
                stageLabel = "Reversement effectué & commission acquise";
            } else if (p.getStatus() == PaymentStatus.SUCCESS && o.getStatus() == OrderStatus.COMPLETED) {
                stage = "DUE_TO_SELLER";
                stageLabel = "Réception confirmée — Dû au vendeur";
            } else if (p.getStatus() == PaymentStatus.SUCCESS && o.getStatus() == OrderStatus.DELIVERED) {
                stage = "DELIVERY_CONFIRMED";
                stageLabel = "Livré — En attente confirmation réception";
            } else if (p.getStatus() == PaymentStatus.SUCCESS) {
                stage = "ACTIVE_ORDER";
                stageLabel = "Paiement reçu — Commande en cours";
            } else {
                continue;
            }

            if (stageFilter != null && !stageFilter.isBlank() && !"ALL".equalsIgnoreCase(stageFilter) && !stageFilter.equalsIgnoreCase(stage)) {
                continue;
            }

            result.add(OrderFundTrackingDto.builder()
                    .orderId(o.getId())
                    .orderNumber(o.getOrderNumber())
                    .productTitle(o.getProduct() != null ? o.getProduct().getTitle() : o.getOrderNumber())
                    .orderStatus(o.getStatus().name())
                    .paymentStatus(p.getStatus().name())
                    .escrowStatus(p.getEscrowStatus().name())
                    .payoutStatus(p.getPayoutStatus().name())
                    .buyerName(o.getBuyer() != null ? o.getBuyer().getFullName() : "N/A")
                    .buyerPhone(o.getBuyer() != null ? o.getBuyer().getPhone() : "N/A")
                    .sellerName(o.getSeller() != null ? o.getSeller().getFullName() : "N/A")
                    .sellerPhone(o.getSeller() != null ? o.getSeller().getPhone() : "N/A")
                    .itemPrice(o.getItemPrice())
                    .validationFee(o.getValidationFee())
                    .deliveryFee(o.getDeliveryFee())
                    .totalPaid(p.getAmount())
                    .commissionRateApplied(o.getCommissionRateApplied())
                    .platformCommission(o.getPlatformCommission())
                    .sellerPayoutNet(o.getSellerPayout())
                    .refundedAmount(r != null && r.getStatus() == RefundStatus.COMPLETED ? r.getAmount() : BigDecimal.ZERO)
                    .hasOpenDispute(hasDispute)
                    .fundStage(stage)
                    .fundStageLabel(stageLabel)
                    .waveReference(p.getWaveTransactionReference())
                    .paymentVerifiedAt(p.getVerifiedAt())
                    .createdAt(o.getCreatedAt())
                    .build());
        }
        return result;
    }

    @Transactional(readOnly = true)
    public CommissionSummaryDto getCommissionsSummary() {
        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc().orElse(null);
        BigDecimal currentRate = setting != null && setting.getCommissionRate() != null
                ? setting.getCommissionRate()
                : new BigDecimal("20.00");

        List<Order> orders = orderRepository.findAll();
        orders.sort(Comparator.comparing(Order::getCreatedAt).reversed());

        Map<Long, Payment> paymentsByOrderId = new HashMap<>();
        for (Payment p : paymentRepository.findAllByOrderByCreatedAtDesc()) {
            if (p.getOrder() != null) paymentsByOrderId.putIfAbsent(p.getOrder().getId(), p);
        }

        BigDecimal totalGenerated = BigDecimal.ZERO;
        BigDecimal totalAccounted = BigDecimal.ZERO;
        BigDecimal totalLocked = BigDecimal.ZERO;
        BigDecimal totalRefundedOrDisputed = BigDecimal.ZERO;
        List<CommissionItemDto> items = new ArrayList<>();

        for (Order o : orders) {
            Payment p = paymentsByOrderId.get(o.getId());
            if (p == null || (p.getStatus() != PaymentStatus.SUCCESS && p.getStatus() != PaymentStatus.REFUNDED)) {
                continue;
            }

            BigDecimal comm = safe(o.getPlatformCommission());
            String commStatus;
            if (o.getStatus() == OrderStatus.DISPUTED || o.getStatus() == OrderStatus.CANCELLED || p.getStatus() == PaymentStatus.REFUNDED) {
                commStatus = "REFUNDED_OR_DISPUTED";
                totalRefundedOrDisputed = totalRefundedOrDisputed.add(comm);
            } else if (o.getStatus() == OrderStatus.COMPLETED) {
                commStatus = "ACCOUNTED_REALIZED";
                totalAccounted = totalAccounted.add(comm);
                totalGenerated = totalGenerated.add(comm);
            } else {
                commStatus = "GENERATED_LOCKED";
                totalLocked = totalLocked.add(comm);
                totalGenerated = totalGenerated.add(comm);
            }

            items.add(CommissionItemDto.builder()
                    .orderId(o.getId())
                    .orderNumber(o.getOrderNumber())
                    .productTitle(o.getProduct() != null ? o.getProduct().getTitle() : o.getOrderNumber())
                    .sellerName(o.getSeller() != null ? o.getSeller().getFullName() : "N/A")
                    .salePrice(o.getItemPrice())
                    .commissionRateApplied(o.getCommissionRateApplied())
                    .commissionAmount(comm)
                    .sellerNetAmount(o.getSellerPayout())
                    .orderStatus(o.getStatus().name())
                    .commissionStatus(commStatus)
                    .createdAt(o.getCreatedAt())
                    .build());
        }

        return CommissionSummaryDto.builder()
                .currentCommissionRate(currentRate)
                .totalGeneratedCommissions(totalGenerated)
                .totalAccountedCommissions(totalAccounted)
                .totalLockedPendingDeliveryCommissions(totalLocked)
                .totalRefundedOrDisputedCommissions(totalRefundedOrDisputed)
                .totalPaidOrders(items.size())
                .items(items)
                .build();
    }

    private BigDecimal safe(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }
}
