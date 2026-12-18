package com.revibeflip.dto;

import com.revibeflip.entity.PlatformSetting;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * État public du mode maintenance et des interrupteurs de fonctionnalités (US-46).
 * Ne contient aucune donnée sensible ou financière.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PlatformStatusDto {
    private boolean maintenanceMode;
    private String maintenanceMessage;
    private boolean registrationEnabled;
    private boolean registrationOtpEnabled;
    private boolean paymentEnabled;
    private boolean listingPublicationEnabled;
    private boolean messagingEnabled;
    private boolean messageRetentionEnabled;
    private int messageRetentionDays;
    private boolean contactMaskingBotEnabled;
    private java.math.BigDecimal sellerPhoneUnlockFee;

    public static PlatformStatusDto allEnabled() {
        return PlatformStatusDto.builder()
                .maintenanceMode(false)
                .maintenanceMessage(null)
                .registrationEnabled(true)
                .registrationOtpEnabled(true)
                .paymentEnabled(true)
                .listingPublicationEnabled(true)
                .messagingEnabled(true)
                .messageRetentionEnabled(false)
                .messageRetentionDays(90)
                .contactMaskingBotEnabled(true)
                .sellerPhoneUnlockFee(java.math.BigDecimal.valueOf(500))
                .build();
    }

    public static PlatformStatusDto fromEntity(PlatformSetting setting) {
        if (setting == null) {
            return allEnabled();
        }
        return PlatformStatusDto.builder()
                .maintenanceMode(Boolean.TRUE.equals(setting.getMaintenanceMode()))
                .maintenanceMessage(setting.getMaintenanceMessage())
                .registrationEnabled(!Boolean.FALSE.equals(setting.getRegistrationEnabled()))
                .registrationOtpEnabled(!Boolean.FALSE.equals(setting.getRegistrationOtpEnabled()))
                .paymentEnabled(!Boolean.FALSE.equals(setting.getPaymentEnabled()))
                .listingPublicationEnabled(!Boolean.FALSE.equals(setting.getListingPublicationEnabled()))
                .messagingEnabled(!Boolean.FALSE.equals(setting.getMessagingEnabled()))
                .messageRetentionEnabled(Boolean.TRUE.equals(setting.getMessageRetentionEnabled()))
                .messageRetentionDays(setting.getMessageRetentionDays() != null ? setting.getMessageRetentionDays() : 90)
                .contactMaskingBotEnabled(!Boolean.FALSE.equals(setting.getContactMaskingBotEnabled()))
                .sellerPhoneUnlockFee(setting.getSellerPhoneUnlockFee() != null ? setting.getSellerPhoneUnlockFee() : java.math.BigDecimal.valueOf(500))
                .build();
    }
}
