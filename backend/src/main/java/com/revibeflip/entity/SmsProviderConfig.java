package com.revibeflip.entity;

import com.revibeflip.entity.enums.SmsProviderType;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Configuration persistée en base du fournisseur OTP SMS (INTECH ou TWILIO),
 * avec stockage chiffré des identifiants sensibles.
 */
@Entity
@Table(name = "sms_provider_configs")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SmsProviderConfig {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "active_provider", nullable = false, length = 20)
    @Builder.Default
    private SmsProviderType activeProvider = SmsProviderType.INTECH;

    @Column(name = "intech_api_url", length = 255)
    private String intechApiUrl;

    @Column(name = "intech_api_key_enc", columnDefinition = "TEXT")
    private String intechApiKeyEncrypted;

    @Column(name = "intech_sender_id", length = 30)
    private String intechSenderId;

    @Column(name = "twilio_account_sid_enc", columnDefinition = "TEXT")
    private String twilioAccountSidEncrypted;

    @Column(name = "twilio_auth_token_enc", columnDefinition = "TEXT")
    private String twilioAuthTokenEncrypted;

    @Column(name = "twilio_from_number", length = 40)
    private String twilioFromNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "updated_by_id")
    private User updatedBy;

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private LocalDateTime updatedAt = LocalDateTime.now();

    @PreUpdate
    public void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
