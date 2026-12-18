package com.revibeflip.dto;

import com.revibeflip.entity.Payment;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * DTO de paiement et conservation des fonds.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentDto {
    private Long id;
    private Long orderId;
    private String paymentMethod;
    private String paymentMethodName;
    private String transactionReference;
    private BigDecimal amount;
    private BigDecimal validationFee;
    private String status;
    private String escrowStatus;
    private String escrowStatusDescription;
    private String payerPhoneNumber;
    private LocalDateTime paymentDate;
    private LocalDateTime escrowReleasedDate;
    private String payoutStatus;
    private String providerMode;
    private String waveTransactionReference;
    private String proofImageUrl;
    private LocalDateTime proofSubmittedAt;
    private String verifiedByName;
    private LocalDateTime verifiedAt;
    private BigDecimal collectedAmount;
    private String fundsCollectedByName;
    private LocalDateTime fundsCollectedAt;
    private String validatedByName;
    private LocalDateTime validatedAt;
    private String verificationNotes;
    private String rejectionReason;
    private String infoRequestMessage;

    public static PaymentDto fromEntity(Payment payment) {
        if (payment == null) return null;
        return PaymentDto.builder()
                .id(payment.getId())
                .orderId(payment.getOrder() != null ? payment.getOrder().getId() : null)
                .paymentMethod(payment.getPaymentMethod() != null ? payment.getPaymentMethod().name() : null)
                .paymentMethodName(payment.getPaymentMethod() != null ? payment.getPaymentMethod().getDisplayName() : null)
                .transactionReference(payment.getTransactionReference())
                .amount(payment.getAmount())
                .validationFee(payment.getValidationFee())
                .status(payment.getStatus() != null ? payment.getStatus().name() : null)
                .escrowStatus(payment.getEscrowStatus() != null ? payment.getEscrowStatus().name() : null)
                .escrowStatusDescription(payment.getEscrowStatus() != null ? payment.getEscrowStatus().getDescription() : null)
                .payerPhoneNumber(payment.getPayerPhoneNumber())
                .paymentDate(payment.getPaymentDate())
                .escrowReleasedDate(payment.getEscrowReleasedDate())
                .payoutStatus(payment.getPayoutStatus() != null ? payment.getPayoutStatus().name() : null)
                .providerMode(payment.getProviderMode() != null ? payment.getProviderMode().name() : null)
                .waveTransactionReference(payment.getWaveTransactionReference())
                .proofImageUrl(payment.getProofImageUrl())
                .proofSubmittedAt(payment.getProofSubmittedAt())
                .verifiedByName(payment.getVerifiedByName())
                .verifiedAt(payment.getVerifiedAt())
                .collectedAmount(payment.getCollectedAmount())
                .fundsCollectedByName(payment.getFundsCollectedByName())
                .fundsCollectedAt(payment.getFundsCollectedAt())
                .validatedByName(payment.getValidatedByName())
                .validatedAt(payment.getValidatedAt())
                .verificationNotes(payment.getVerificationNotes())
                .rejectionReason(payment.getRejectionReason())
                .infoRequestMessage(payment.getInfoRequestMessage())
                .build();
    }
}
