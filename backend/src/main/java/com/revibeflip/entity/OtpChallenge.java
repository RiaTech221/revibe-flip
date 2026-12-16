package com.revibeflip.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Défi OTP persisté avant création du compte : le numéro et le code vérifié
 * sont stockés ici, le {@link User} n'est créé qu'après validation de l'OTP.
 * Évite les comptes fantômes PENDING_OTP et l'impasse « numéro déjà utilisé »
 * lorsqu'un utilisateur abandonne avant la vérification.
 */
@Entity
@Table(name = "otp_challenges")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OtpChallenge {

    public static final String PURPOSE_REGISTER = "REGISTER";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 30)
    private String phone;

    @Column(nullable = false, length = 30)
    @Builder.Default
    private String purpose = PURPOSE_REGISTER;

    @Column(name = "otp_code", length = 120)
    private String otpCode;

    @Column(name = "otp_expires_at")
    private LocalDateTime otpExpiresAt;

    @Column(name = "otp_attempts", nullable = false)
    @Builder.Default
    private Integer otpAttempts = 0;

    @Column(name = "otp_last_sent_at")
    private LocalDateTime otpLastSentAt;

    /** Date de validation réussie de l'OTP : le compte n'est créé qu'à la finalisation (mot de passe). */
    @Column(name = "otp_verified_at")
    private LocalDateTime otpVerifiedAt;

    // Payload d'inscription reporté : recopié dans le User à la validation OTP
    @Column(name = "first_name", length = 60)
    private String firstName;

    @Column(name = "last_name", length = 60)
    private String lastName;

    @Column(length = 120)
    private String email;

    @Column(name = "country_code", length = 10)
    private String countryCode;

    /** Mot de passe déjà hashé (jamais en clair), recopié tel quel dans User.password. */
    @Column(name = "encoded_password", length = 255)
    private String encodedPassword;

    @Column(name = "created_at", nullable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private LocalDateTime updatedAt = LocalDateTime.now();

    @PreUpdate
    public void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
