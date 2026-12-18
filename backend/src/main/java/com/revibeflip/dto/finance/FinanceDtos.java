package com.revibeflip.dto.finance;

import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Ensemble des DTOs du module financier Wave Business (paiements manuels, suivi des fonds,
 * commissions, reversements vendeurs, litiges, remboursements, journal immuable et rapprochement).
 */
public class FinanceDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class WavePaymentConfigDto {
        private String providerMode;
        private String merchantName;
        private String merchantPhone;
        private String instructions;
        private String currency;
        private String paymentLink;
        private boolean waveLinkAvailable;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class WaveModeStatusDto {
        private String activeMode; // WAVE_MANUAL ou WAVE_API
        private boolean apiKeyConfigured;
        private boolean webhookSecretConfigured;
        private boolean apiCheckoutReady;
        private boolean manualLinkConfigured;
        private String webhookEndpointPath;
        private String successUrl;
        private String errorUrl;
        private String updatedBy;
        private LocalDateTime updatedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateWaveModeRequest {
        @NotBlank(message = "Le mode Wave est obligatoire (WAVE_MANUAL ou WAVE_API)")
        private String wavePaymentMode;

        @Size(max = 500, message = "URL de succès trop longue")
        private String successUrl;

        @Size(max = 500, message = "URL d'erreur trop longue")
        private String errorUrl;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SubmitWaveProofRequest {
        @NotBlank(message = "La référence de transaction Wave est obligatoire")
        @Size(min = 6, max = 120, message = "La référence Wave doit contenir entre 6 et 120 caractères")
        @jakarta.validation.constraints.Pattern(
                regexp = "^[A-Za-z0-9\\-_./ ]+$",
                message = "La référence Wave ne doit contenir que des lettres, chiffres ou tirets"
        )
        private String waveTransactionReference;

        @Size(max = 500, message = "L'URL de la capture justificative ne doit pas dépasser 500 caractères")
        private String proofImageUrl;

        @Size(max = 30, message = "Numéro Wave payeur invalide")
        private String payerPhoneNumber;

        @Size(max = 500, message = "Note trop longue")
        private String buyerNotes;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VerifyPaymentDecisionRequest {
        @Size(max = 1000, message = "Le commentaire ne doit pas dépasser 1000 caractères")
        private String message;

        @Size(max = 120, message = "La référence Wave vérifiée ne doit pas dépasser 120 caractères")
        private String verifiedWaveReference;

        @DecimalMin(value = "0.01", message = "Le montant constaté doit être supérieur à 0")
        private BigDecimal collectedAmount;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateWaveBalanceRequest {
        @NotNull(message = "Le solde réel constaté sur Wave Business est requis")
        @DecimalMin(value = "0.00", message = "Le solde ne peut pas être négatif")
        private BigDecimal waveReportedBalance;

        @Size(max = 500)
        private String notes;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FinanceDashboardDto {
        private BigDecimal confirmedPaymentsTotal;
        private long totalTransactionsCount;
        private long pendingVerificationCount;
        private BigDecimal pendingVerificationAmount;
        private long fundsVerifiedCount;
        private BigDecimal fundsVerifiedAmount;
        private long infoRequestedCount;
        private BigDecimal undeliveredOrdersFunds;
        private long undeliveredOrdersCount;
        private BigDecimal deliveredPendingConfirmationFunds;
        private BigDecimal dueToSellersAmount;
        private long pendingPayoutsCount;
        private BigDecimal completedPayoutsAmount;
        private long completedPayoutsCount;
        private BigDecimal generatedCommissionsAmount;
        private BigDecimal realizedCommissionsAmount;
        private BigDecimal disputedOrRefundedCommissionsAmount;
        private BigDecimal refundedAmount;
        private long refundsCompletedCount;
        private long pendingRefundsCount;
        private BigDecimal disputedAmount;
        private long openDisputesCount;
        private long openReconciliationAnomaliesCount;

        private BigDecimal revibeTrackedNetPosition;
        private BigDecimal waveBusinessReportedBalance;
        private LocalDateTime waveBalanceUpdatedAt;
        private String waveBalanceUpdatedBy;
        private BigDecimal balanceGap;
        private String accountingNotice;
        private BigDecimal currentCommissionRate;
        private BigDecimal currentValidationFeeRate;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrderFundTrackingDto {
        private Long orderId;
        private String orderNumber;
        private String productTitle;
        private String orderStatus;
        private String paymentStatus;
        private String escrowStatus;
        private String payoutStatus;
        private String buyerName;
        private String buyerPhone;
        private String sellerName;
        private String sellerPhone;
        private BigDecimal itemPrice;
        private BigDecimal validationFee;
        private BigDecimal deliveryFee;
        private BigDecimal totalPaid;
        private BigDecimal commissionRateApplied;
        private BigDecimal platformCommission;
        private BigDecimal sellerPayoutNet;
        private BigDecimal refundedAmount;
        private boolean hasOpenDispute;
        private String fundStage;
        private String fundStageLabel;
        private String waveReference;
        private LocalDateTime paymentVerifiedAt;
        private LocalDateTime createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CommissionItemDto {
        private Long orderId;
        private String orderNumber;
        private String productTitle;
        private String sellerName;
        private BigDecimal salePrice;
        private BigDecimal commissionRateApplied;
        private BigDecimal commissionAmount;
        private BigDecimal sellerNetAmount;
        private String orderStatus;
        private String commissionStatus; // GENERATED_LOCKED, ACCOUNTED_REALIZED, REFUNDED_OR_DISPUTED
        private LocalDateTime createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CommissionSummaryDto {
        private BigDecimal currentCommissionRate;
        private BigDecimal totalGeneratedCommissions;
        private BigDecimal totalAccountedCommissions;
        private BigDecimal totalLockedPendingDeliveryCommissions;
        private BigDecimal totalRefundedOrDisputedCommissions;
        private long totalPaidOrders;
        private List<CommissionItemDto> items;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SellerPayoutDto {
        private Long id;
        private Long orderId;
        private String orderNumber;
        private Long sellerId;
        private String sellerName;
        private String sellerPhone;
        private String productTitle;
        private BigDecimal salePrice;
        private BigDecimal platformCommission;
        private BigDecimal commissionRateApplied;
        private BigDecimal netAmount;
        private BigDecimal amountSent;
        private String status;
        private String statusLabel;
        private String waveTransferReference;
        private LocalDateTime transferDate;
        private String beneficiaryName;
        private String beneficiaryPhone;
        private String proofImageUrl;
        private Long operatorUserId;
        private String operatorName;
        private String notes;
        private boolean blockedByDispute;
        private LocalDateTime createdAt;
        private LocalDateTime completedAt;

        public static SellerPayoutDto fromEntity(SellerPayout sp) {
            String productTitle = sp.getOrder() != null && sp.getOrder().getProduct() != null
                    ? sp.getOrder().getProduct().getTitle()
                    : sp.getOrderNumber();
            BigDecimal rate = sp.getOrder() != null ? sp.getOrder().getCommissionRateApplied() : null;
            return SellerPayoutDto.builder()
                    .id(sp.getId())
                    .orderId(sp.getOrder() != null ? sp.getOrder().getId() : null)
                    .orderNumber(sp.getOrderNumber())
                    .sellerId(sp.getSeller() != null ? sp.getSeller().getId() : null)
                    .sellerName(sp.getSeller() != null ? sp.getSeller().getFullName() : sp.getBeneficiaryName())
                    .sellerPhone(sp.getSeller() != null ? sp.getSeller().getPhone() : sp.getBeneficiaryPhone())
                    .productTitle(productTitle)
                    .salePrice(sp.getSalePrice())
                    .platformCommission(sp.getPlatformCommission())
                    .commissionRateApplied(rate)
                    .netAmount(sp.getNetAmount())
                    .amountSent(sp.getAmountSent())
                    .status(sp.getStatus() != null ? sp.getStatus().name() : PayoutStatus.PENDING.name())
                    .statusLabel(switch (sp.getStatus()) {
                        case COMPLETED -> "Effectué";
                        case PENDING -> "En attente de transfert";
                        case PROCESSING -> "En cours";
                        case FAILED -> "Échoué";
                        case MANUAL_REQUIRED -> "Traitement manuel requis";
                        case NONE -> "Aucun";
                    })
                    .waveTransferReference(sp.getWaveTransferReference())
                    .transferDate(sp.getTransferDate())
                    .beneficiaryName(sp.getBeneficiaryName())
                    .beneficiaryPhone(sp.getBeneficiaryPhone())
                    .proofImageUrl(sp.getProofImageUrl())
                    .operatorUserId(sp.getOperatorUserId())
                    .operatorName(sp.getOperatorName())
                    .notes(sp.getNotes())
                    .blockedByDispute(Boolean.TRUE.equals(sp.getBlockedByDispute()))
                    .createdAt(sp.getCreatedAt())
                    .completedAt(sp.getCompletedAt())
                    .build();
        }
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CompleteSellerPayoutRequest {
        @NotNull(message = "Le montant réellement envoyé est obligatoire")
        @DecimalMin(value = "1.00", message = "Le montant doit être positif")
        private BigDecimal amountSent;

        @NotBlank(message = "La référence de transaction Wave est obligatoire")
        @Size(max = 120)
        private String waveTransferReference;

        private LocalDateTime transferDate;

        @NotBlank(message = "Le nom du bénéficiaire est obligatoire")
        @Size(max = 150)
        private String beneficiaryName;

        @NotBlank(message = "Le téléphone du bénéficiaire est obligatoire")
        @Size(max = 40)
        private String beneficiaryPhone;

        @Size(max = 500)
        private String proofImageUrl;

        @Size(max = 1000)
        private String notes;

        @AssertTrue(message = "Vous devez confirmer avoir vérifié l'exécution réelle du virement sur Wave Business")
        private boolean transferVerified;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OpenDisputeRequest {
        @NotNull(message = "Le motif du litige est obligatoire")
        private DisputeReason reason;

        @NotBlank(message = "Veuillez décrire le problème rencontré")
        @Size(max = 2000)
        private String description;

        private List<String> proofUrls;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SubmitDisputeInfoRequest {
        @NotBlank(message = "Veuillez saisir vos informations complémentaires")
        @Size(max = 2000)
        private String additionalInfo;

        private List<String> proofUrls;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DisputeDecisionRequest {
        @NotNull(message = "La décision administrateur est obligatoire")
        private DisputeDecisionType decision;

        @NotBlank(message = "Une justification détaillée est obligatoire")
        @Size(max = 2000)
        private String justification;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DisputeHistoryDto {
        private Long id;
        private String actionType;
        private String actionLabel;
        private Long actorUserId;
        private String actorName;
        private String actorRole;
        private String comment;
        private String attachmentUrl;
        private String previousStatus;
        private String newStatus;
        private LocalDateTime createdAt;

        public static DisputeHistoryDto fromEntity(DisputeHistory h) {
            return DisputeHistoryDto.builder()
                    .id(h.getId())
                    .actionType(h.getActionType().name())
                    .actionLabel(h.getActionType().getLabel())
                    .actorUserId(h.getActorUserId())
                    .actorName(h.getActorName())
                    .actorRole(h.getActorRole())
                    .comment(h.getComment())
                    .attachmentUrl(h.getAttachmentUrl())
                    .previousStatus(h.getPreviousStatus() != null ? h.getPreviousStatus().name() : null)
                    .newStatus(h.getNewStatus().name())
                    .createdAt(h.getCreatedAt())
                    .build();
        }
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DisputeDto {
        private Long id;
        private Long orderId;
        private String orderNumber;
        private String productTitle;
        private Long paymentId;
        private Long buyerId;
        private String buyerName;
        private String buyerPhone;
        private Long sellerId;
        private String sellerName;
        private String sellerPhone;
        private BigDecimal disputedAmount;
        private String reason;
        private String reasonLabel;
        private String description;
        private List<String> proofUrls;
        private String status;
        private String statusLabel;
        private String requestedInfoMessage;
        private String buyerAdditionalInfo;
        private List<String> buyerAdditionalProofUrls;
        private String adminDecision;
        private String decisionJustification;
        private Long decidedById;
        private String decidedByName;
        private LocalDateTime decidedAt;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
        private List<DisputeHistoryDto> history;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AuthorizeRefundRequest {
        @NotNull(message = "La commande concernée est obligatoire")
        private Long orderId;

        @NotBlank(message = "Le motif du remboursement est obligatoire")
        @Size(max = 1000)
        private String reason;

        private Long disputeId;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CompleteRefundRequest {
        @NotBlank(message = "La référence de l'opération Wave est obligatoire")
        @Size(max = 120)
        private String waveRefundReference;

        @NotNull(message = "Le montant remboursé est obligatoire")
        @DecimalMin(value = "1.00")
        private BigDecimal amount;

        private LocalDateTime refundDate;

        @Size(max = 1000)
        private String reason;

        @Size(max = 500)
        private String proofImageUrl;

        @Size(max = 1000)
        private String notes;

        @AssertTrue(message = "La vérification réelle du remboursement sur Wave Business est requise")
        private boolean refundVerified;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RefundDto {
        private Long id;
        private Long orderId;
        private String orderNumber;
        private Long paymentId;
        private Long disputeId;
        private Long buyerId;
        private String buyerName;
        private String buyerPhone;
        private BigDecimal amount;
        private String status;
        private String statusLabel;
        private String reason;
        private Long authorizedById;
        private String authorizedByName;
        private LocalDateTime authorizedAt;
        private Long preparedById;
        private String preparedByName;
        private LocalDateTime preparedAt;
        private String waveRefundReference;
        private LocalDateTime refundDate;
        private String proofImageUrl;
        private Long operatorUserId;
        private String operatorName;
        private String notes;
        private LocalDateTime completedAt;
        private LocalDateTime createdAt;

        public static RefundDto fromEntity(Refund r) {
            return RefundDto.builder()
                    .id(r.getId())
                    .orderId(r.getOrder() != null ? r.getOrder().getId() : null)
                    .orderNumber(r.getOrderNumber())
                    .paymentId(r.getPayment() != null ? r.getPayment().getId() : null)
                    .disputeId(r.getDispute() != null ? r.getDispute().getId() : null)
                    .buyerId(r.getBuyer() != null ? r.getBuyer().getId() : null)
                    .buyerName(r.getBuyer() != null ? r.getBuyer().getFullName() : null)
                    .buyerPhone(r.getBuyer() != null ? r.getBuyer().getPhone() : null)
                    .amount(r.getAmount())
                    .status(r.getStatus().name())
                    .statusLabel(r.getStatus().getLabel())
                    .reason(r.getReason())
                    .authorizedById(r.getAuthorizedById())
                    .authorizedByName(r.getAuthorizedByName())
                    .authorizedAt(r.getAuthorizedAt())
                    .preparedById(r.getPreparedById())
                    .preparedByName(r.getPreparedByName())
                    .preparedAt(r.getPreparedAt())
                    .waveRefundReference(r.getWaveRefundReference())
                    .refundDate(r.getRefundDate())
                    .proofImageUrl(r.getProofImageUrl())
                    .operatorUserId(r.getOperatorUserId())
                    .operatorName(r.getOperatorName())
                    .notes(r.getNotes())
                    .completedAt(r.getCompletedAt())
                    .createdAt(r.getCreatedAt())
                    .build();
        }
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FinancialOperationDto {
        private Long id;
        private String operationReference;
        private String operationType;
        private String operationTypeLabel;
        private BigDecimal amount;
        private Long orderId;
        private String orderNumber;
        private Long paymentId;
        private Long buyerId;
        private String buyerName;
        private Long sellerId;
        private String sellerName;
        private Long actorUserId;
        private String actorName;
        private String actorRole;
        private String status;
        private String waveReference;
        private Long correctsOperationId;
        private String justification;
        private String description;
        private LocalDateTime createdAt;

        public static FinancialOperationDto fromEntity(FinancialOperation fo) {
            return FinancialOperationDto.builder()
                    .id(fo.getId())
                    .operationReference(fo.getOperationReference())
                    .operationType(fo.getOperationType().name())
                    .operationTypeLabel(fo.getOperationType().getLabel())
                    .amount(fo.getAmount())
                    .orderId(fo.getOrderId())
                    .orderNumber(fo.getOrderNumber())
                    .paymentId(fo.getPaymentId())
                    .buyerId(fo.getBuyerId())
                    .buyerName(fo.getBuyerName())
                    .sellerId(fo.getSellerId())
                    .sellerName(fo.getSellerName())
                    .actorUserId(fo.getActorUserId())
                    .actorName(fo.getActorName())
                    .actorRole(fo.getActorRole())
                    .status(fo.getStatus())
                    .waveReference(fo.getWaveReference())
                    .correctsOperationId(fo.getCorrectsOperationId())
                    .justification(fo.getJustification())
                    .description(fo.getDescription())
                    .createdAt(fo.getCreatedAt())
                    .build();
        }
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreateCorrectionOperationRequest {
        private Long correctsOperationId;

        private String orderNumber;

        @NotNull(message = "Le montant correctif est obligatoire")
        private BigDecimal amount;

        @Size(max = 120)
        private String waveReference;

        @NotBlank(message = "Une justification écrite est obligatoire pour toute opération corrective")
        @Size(max = 1000)
        private String justification;

        @Size(max = 1000)
        private String description;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class WaveStatementLineRequest {
        @NotNull(message = "Le sens de l'opération Wave est obligatoire")
        private WaveStatementDirection direction;

        @NotBlank(message = "La référence Wave de la ligne est obligatoire")
        @Size(max = 120)
        private String waveReference;

        @NotNull(message = "Le montant de la ligne Wave est obligatoire")
        @DecimalMin(value = "0.01")
        private BigDecimal amount;

        @Size(max = 40)
        private String counterpartyPhone;

        private LocalDateTime transactionDate;

        @Size(max = 64)
        private String orderNumberHint;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RunReconciliationRequest {
        private LocalDateTime periodStart;
        private LocalDateTime periodEnd;
        private BigDecimal waveReportedBalance;

        @Size(max = 1000)
        private String notes;

        @NotEmpty(message = "Veuillez fournir au moins une ligne du relevé Wave Business à rapprocher")
        @Valid
        private List<WaveStatementLineRequest> lines;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ResolveAnomalyRequest {
        @NotNull(message = "Le nouveau statut de l'anomalie est obligatoire")
        private AnomalyStatus status;

        @NotBlank(message = "Veuillez préciser comment l'anomalie a été traitée")
        @Size(max = 1000)
        private String resolutionNotes;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ReconciliationAnomalyDto {
        private Long id;
        private Long batchId;
        private String anomalyType;
        private String anomalyTypeLabel;
        private String status;
        private String direction;
        private String waveReference;
        private BigDecimal waveAmount;
        private String waveCounterpartyPhone;
        private LocalDateTime waveTransactionDate;
        private Long orderId;
        private String orderNumber;
        private Long paymentId;
        private Long sellerPayoutId;
        private BigDecimal expectedAmount;
        private BigDecimal amountGap;
        private String description;
        private String resolutionNotes;
        private String resolvedByName;
        private LocalDateTime resolvedAt;
        private LocalDateTime createdAt;

        public static ReconciliationAnomalyDto fromEntity(ReconciliationAnomaly a) {
            return ReconciliationAnomalyDto.builder()
                    .id(a.getId())
                    .batchId(a.getBatch() != null ? a.getBatch().getId() : null)
                    .anomalyType(a.getAnomalyType().name())
                    .anomalyTypeLabel(a.getAnomalyType().getLabel())
                    .status(a.getStatus().name())
                    .direction(a.getDirection() != null ? a.getDirection().name() : null)
                    .waveReference(a.getWaveReference())
                    .waveAmount(a.getWaveAmount())
                    .waveCounterpartyPhone(a.getWaveCounterpartyPhone())
                    .waveTransactionDate(a.getWaveTransactionDate())
                    .orderId(a.getOrderId())
                    .orderNumber(a.getOrderNumber())
                    .paymentId(a.getPaymentId())
                    .sellerPayoutId(a.getSellerPayoutId())
                    .expectedAmount(a.getExpectedAmount())
                    .amountGap(a.getAmountGap())
                    .description(a.getDescription())
                    .resolutionNotes(a.getResolutionNotes())
                    .resolvedByName(a.getResolvedByName())
                    .resolvedAt(a.getResolvedAt())
                    .createdAt(a.getCreatedAt())
                    .build();
        }
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ReconciliationBatchDto {
        private Long id;
        private String batchReference;
        private String createdByName;
        private LocalDateTime periodStart;
        private LocalDateTime periodEnd;
        private BigDecimal waveReportedBalance;
        private BigDecimal appConfirmedPaymentsTotal;
        private Integer totalWaveLines;
        private Integer matchedCount;
        private Integer anomalyCount;
        private String notes;
        private LocalDateTime createdAt;
        private List<ReconciliationAnomalyDto> anomalies;

        public static ReconciliationBatchDto fromEntity(WaveReconciliationBatch b, List<ReconciliationAnomaly> anomalies) {
            return ReconciliationBatchDto.builder()
                    .id(b.getId())
                    .batchReference(b.getBatchReference())
                    .createdByName(b.getCreatedByName())
                    .periodStart(b.getPeriodStart())
                    .periodEnd(b.getPeriodEnd())
                    .waveReportedBalance(b.getWaveReportedBalance())
                    .appConfirmedPaymentsTotal(b.getAppConfirmedPaymentsTotal())
                    .totalWaveLines(b.getTotalWaveLines())
                    .matchedCount(b.getMatchedCount())
                    .anomalyCount(b.getAnomalyCount())
                    .notes(b.getNotes())
                    .createdAt(b.getCreatedAt())
                    .anomalies(anomalies.stream().map(ReconciliationAnomalyDto::fromEntity).toList())
                    .build();
        }
    }
}
