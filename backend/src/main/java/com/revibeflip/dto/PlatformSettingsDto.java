package com.revibeflip.dto;

import com.revibeflip.entity.PlatformSetting;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Objet de transfert de données (DTO) pour PlatformSettingsDto dans l'écosystème ReVibe FliP.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PlatformSettingsDto {
    private Long id;
    private BigDecimal commissionRate; // 20.0
    private BigDecimal validationFeeRate; // 1.0
    private String platformName;
    private String supportEmail;
    private String supportPhone;
    private String currency;
    private Integer offerValidityHours;
    private Integer reservationDurationHours;
    private String waveMerchantName;
    private String waveMerchantPhone;
    private String wavePaymentInstructions;
    private BigDecimal waveBusinessReportedBalance;
    private LocalDateTime waveBalanceUpdatedAt;
    private String waveBalanceUpdatedBy;
    private BigDecimal sellerPhoneUnlockFee;
    private Boolean contactMaskingBotEnabled;
    private String updatedBy;
    private LocalDateTime updatedAt;

    public static PlatformSettingsDto fromEntity(PlatformSetting setting) {
        if (setting == null) return null;
        return PlatformSettingsDto.builder()
                .id(setting.getId())
                .commissionRate(setting.getCommissionRate())
                .validationFeeRate(setting.getValidationFeeRate())
                .platformName(setting.getPlatformName())
                .supportEmail(setting.getSupportEmail())
                .supportPhone(setting.getSupportPhone())
                .currency(setting.getCurrency())
                .offerValidityHours(setting.getOfferValidityHours() != null ? setting.getOfferValidityHours() : 24)
                .reservationDurationHours(setting.getReservationDurationHours() != null ? setting.getReservationDurationHours() : 24)
                .waveMerchantName(setting.getWaveMerchantName() != null ? setting.getWaveMerchantName() : "ReVibe FliP Wave Business")
                .waveMerchantPhone(setting.getWaveMerchantPhone() != null && !"+221 77 000 00 00".equals(setting.getWaveMerchantPhone().trim())
                        ? setting.getWaveMerchantPhone()
                        : "")
                .wavePaymentInstructions(setting.getWavePaymentInstructions())
                .waveBusinessReportedBalance(setting.getWaveBusinessReportedBalance())
                .waveBalanceUpdatedAt(setting.getWaveBalanceUpdatedAt())
                .waveBalanceUpdatedBy(setting.getWaveBalanceUpdatedBy())
                .sellerPhoneUnlockFee(setting.getSellerPhoneUnlockFee() != null ? setting.getSellerPhoneUnlockFee() : BigDecimal.valueOf(500.00))
                .contactMaskingBotEnabled(!Boolean.FALSE.equals(setting.getContactMaskingBotEnabled()))
                .updatedBy(setting.getUpdatedBy() != null ? setting.getUpdatedBy().getFullName() : "Admin Système")
                .updatedAt(setting.getUpdatedAt())
                .build();
    }
}
