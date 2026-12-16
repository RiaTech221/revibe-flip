package com.revibeflip.dto;

import com.revibeflip.entity.enums.ContactUnlockStatus;
import com.revibeflip.entity.enums.PaymentMethod;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * DTOs pour le paiement de déblocage du numéro de téléphone vendeur (500 FCFA).
 */
public class ContactUnlockDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class InitiateContactUnlockRequest {
        @NotNull(message = "L'identifiant du vendeur est obligatoire.")
        private Long sellerId;

        private Long productId;
        private Long conversationId;

        @NotNull(message = "La méthode de paiement est obligatoire.")
        private PaymentMethod paymentMethod;

        @NotBlank(message = "Le numéro de téléphone payeur est obligatoire.")
        private String phoneNumber;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ContactUnlockInitiationResponse {
        private boolean alreadyUnlocked;
        private boolean unlocked;
        private Long sellerId;
        private String sellerPhone;
        private Long unlockId;
        private String reference;
        private String token;
        private String redirectUrl;
        private BigDecimal amount;
        private String currency;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ContactUnlockStatusDto {
        private Long sellerId;
        private String sellerName;
        private boolean unlocked;
        private String sellerPhone;
        private BigDecimal feeAmount;
        private String currency;
        private String pendingReference;
        private ContactUnlockStatus status;
        private LocalDateTime unlockedAt;
    }
}
