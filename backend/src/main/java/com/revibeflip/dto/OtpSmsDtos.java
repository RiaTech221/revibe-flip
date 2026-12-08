package com.revibeflip.dto;

import com.revibeflip.entity.enums.SmsProviderType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * DTOs pour la configuration dynamique du fournisseur OTP SMS (INTECH / TWILIO).
 * Aucun secret en clair n'est jamais renvoyé dans les réponses API.
 */
public class OtpSmsDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OtpSmsConfigDto {
        private SmsProviderType activeProvider;
        private String intechApiUrl;
        private String intechSenderId;
        private boolean hasIntechApiKey;
        private boolean intechConfigured;

        private String twilioFromNumber;
        private boolean hasTwilioAccountSid;
        private boolean hasTwilioAuthToken;
        private boolean twilioConfigured;

        private String updatedByName;
        private LocalDateTime updatedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateOtpSmsConfigRequest {
        @NotNull(message = "Le fournisseur actif (INTECH ou TWILIO) est obligatoire.")
        private SmsProviderType activeProvider;

        @Size(max = 255, message = "L'URL API INTECH ne peut pas dépasser 255 caractères.")
        private String intechApiUrl;

        @Size(max = 500, message = "La clé API INTECH est trop longue.")
        private String intechApiKey;

        @Size(max = 30, message = "Le Sender ID INTECH ne peut pas dépasser 30 caractères.")
        private String intechSenderId;

        @Size(max = 120, message = "Le Account SID Twilio est trop long.")
        private String twilioAccountSid;

        @Size(max = 200, message = "Le Auth Token Twilio est trop long.")
        private String twilioAuthToken;

        @Size(max = 40, message = "Le numéro d'expédition Twilio ne peut pas dépasser 40 caractères.")
        private String twilioFromNumber;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SendTestSmsRequest {
        private SmsProviderType provider;

        @NotBlank(message = "Le numéro de téléphone de test est obligatoire.")
        @Pattern(regexp = "^\\+?[1-9][0-9\\s.-]{6,19}$", message = "Format de téléphone invalide (ex: +221771234567).")
        private String phone;

        // Permet éventuellement de tester avec des identifiants saisis avant enregistrement
        private String intechApiUrl;
        private String intechApiKey;
        private String intechSenderId;
        private String twilioAccountSid;
        private String twilioAuthToken;
        private String twilioFromNumber;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SendTestSmsResultDto {
        private boolean success;
        private SmsProviderType provider;
        private String maskedPhone;
        private String message;
    }
}
