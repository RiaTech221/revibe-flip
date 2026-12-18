package com.revibeflip.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Requête de mise à jour partielle du mode maintenance et des interrupteurs (US-46).
 * Seuls les champs non nuls sont appliqués.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdatePlatformStatusRequest {
    private Boolean maintenanceMode;
    private String maintenanceMessage;
    private Boolean registrationEnabled;
    private Boolean registrationOtpEnabled;
    private Boolean paymentEnabled;
    private Boolean listingPublicationEnabled;
    private Boolean messagingEnabled;
    private Boolean contactMaskingBotEnabled;
}
