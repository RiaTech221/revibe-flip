package com.revibeflip.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Entité JPA stockant les paramètres dynamiques globaux (taux de commission, frais de validation).
 */
@Entity
@Table(name = "platform_settings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PlatformSetting {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, precision = 5, scale = 2)
    @Builder.Default
    private BigDecimal commissionRate = BigDecimal.valueOf(20.0); // 20% commission plateforme

    @Column(nullable = false, precision = 5, scale = 2)
    @Builder.Default
    private BigDecimal validationFeeRate = BigDecimal.valueOf(1.0); // 1% frais de validation séquestre

    @Column(nullable = false, length = 100)
    @Builder.Default
    private String platformName = "ReVibe FliP";

    @Column(nullable = false, length = 100)
    @Builder.Default
    private String supportEmail = "contact@revibeflip.com";

    @Column(nullable = false, length = 30)
    @Builder.Default
    private String supportPhone = "+221 77 123 45 67";

    @Column(nullable = false, length = 10)
    @Builder.Default
    private String currency = "FCFA";

    @Column(nullable = false)
    @Builder.Default
    private Integer offerValidityHours = 24; // Durée de validité d'une offre en heures

    @Column(nullable = false)
    @Builder.Default
    private Integer reservationDurationHours = 24; // Durée de réservation avant paiement en heures

    // --- Footer & Support Content ---
    @Column(length = 255)
    @Builder.Default
    private String footerCatchphrase = "La marketplace sénégalaise de seconde main dédiée aux vêtements et articles du quotidien.";

    @Column(length = 255)
    @Builder.Default
    private String footerCopyright = "© {year} ReVibe FliP. Tous droits réservés.";

    @Column(length = 150)
    @Builder.Default
    private String supportAddress = "Dakar, Sénégal";

    @Column(length = 100)
    @Builder.Default
    private String supportHours = "Lun - Sam : 08h00 - 20h00";

    // --- Réseaux Sociaux (URLs configurables par l'admin) ---
    @Column(length = 255)
    @Builder.Default
    private String socialInstagram = "https://instagram.com/revibeflip";

    @Column(length = 255)
    @Builder.Default
    private String socialFacebook = "https://facebook.com/revibeflip";

    @Column(length = 255)
    @Builder.Default
    private String socialTiktok = "https://tiktok.com/@revibeflip";

    @Column(length = 255)
    @Builder.Default
    private String socialWhatsapp = "https://wa.me/221771234567";

    @Column(length = 255)
    private String socialX;

    @Column(length = 255)
    private String socialYoutube;

    @Column(length = 255)
    private String socialLinkedin;

    // --- Bandeau d'annonce temporaire en haut du site ---
    @Column(nullable = false)
    @Builder.Default
    private Boolean announcementEnabled = false;

    @Column(length = 255)
    @Builder.Default
    private String announcementMessage = "🎉 Bienvenue sur ReVibe FliP : Achetez & vendez vos articles de seconde main en toute sécurité à Dakar !";

    @Column(length = 255)
    private String announcementLink;

    private LocalDateTime announcementStartDate;

    private LocalDateTime announcementEndDate;

    // --- Textes vitrine d'accueil éditables ---
    @Column(length = 200)
    @Builder.Default
    private String heroTitle = "Donnez une seconde vie à votre style à Dakar";

    @Column(length = 300)
    @Builder.Default
    private String heroSubtitle = "Achetez et vendez des vêtements et accessoires authentiques de seconde main en toute sécurité grâce au paiement sous séquestre.";

    @Column(length = 100)
    @Builder.Default
    private String heroCtaText = "Explorer le catalogue";

    @Column(length = 200)
    @Builder.Default
    private String heroCtaLink = "/catalog";

    @Column(length = 500)
    private String heroImageUrl;

    @Column(length = 500)
    private String logoLightBgUrl;

    @Column(length = 500)
    private String logoDarkBgUrl;

    // --- US-46 : Mode maintenance de la plateforme et interrupteurs de fonctionnalités ---
    @Column(nullable = false)
    @Builder.Default
    private Boolean maintenanceMode = false;

    @Column(length = 500)
    private String maintenanceMessage;

    @Column(nullable = false)
    @Builder.Default
    private Boolean registrationEnabled = true;

    @Column(nullable = false, columnDefinition = "boolean default true")
    @Builder.Default
    private Boolean registrationOtpEnabled = true;

    @Column(nullable = false)
    @Builder.Default
    private Boolean paymentEnabled = true;

    @Column(nullable = false)
    @Builder.Default
    private Boolean listingPublicationEnabled = true;

    @Column(nullable = false)
    @Builder.Default
    private Boolean messagingEnabled = true;

    // --- US-57 : Suppression automatique des anciens messages ---
    @Column(nullable = false, columnDefinition = "boolean default false")
    @Builder.Default
    private Boolean messageRetentionEnabled = false;

    @Column(nullable = false, columnDefinition = "int default 90")
    @Builder.Default
    private Integer messageRetentionDays = 90;

    private LocalDateTime lastMessagePurgeAt;

    private Long lastMessagePurgeCount;

    // --- Déblocage payant du téléphone vendeur & bot de masquage en messagerie ---
    @Column(nullable = false, precision = 12, scale = 2, columnDefinition = "decimal(12,2) default 500.00")
    @Builder.Default
    private BigDecimal sellerPhoneUnlockFee = BigDecimal.valueOf(500.00);

    @Column(nullable = false, columnDefinition = "boolean default true")
    @Builder.Default
    private Boolean contactMaskingBotEnabled = true;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "updated_by_id")
    private User updatedBy;

    @Column(name = "wave_merchant_name", length = 120)
    @Builder.Default
    private String waveMerchantName = "ReVibe FliP Wave Business";

    @Column(name = "wave_merchant_phone", length = 40)
    private String waveMerchantPhone;

    @Column(name = "wave_payment_instructions", columnDefinition = "TEXT")
    private String wavePaymentInstructions;

    @Column(name = "wave_business_reported_balance", precision = 14, scale = 2)
    private BigDecimal waveBusinessReportedBalance;

    @Column(name = "wave_balance_updated_at")
    private LocalDateTime waveBalanceUpdatedAt;

    @Column(name = "wave_balance_updated_by", length = 150)
    private String waveBalanceUpdatedBy;

    @Column(name = "wave_payment_mode", length = 30, nullable = false)
    @Builder.Default
    private String wavePaymentMode = "WAVE_MANUAL";

    @Column(name = "wave_checkout_success_url", length = 500)
    private String waveCheckoutSuccessUrl;

    @Column(name = "wave_checkout_error_url", length = 500)
    private String waveCheckoutErrorUrl;

    @Builder.Default
    private LocalDateTime updatedAt = LocalDateTime.now();

    @PreUpdate
    public void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
