package com.revibeflip.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Configuration persistée des alertes automatiques destinées au Mainteneur (Email / SMS).
 */
@Entity
@Table(name = "maintainer_alert_configs")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MaintainerAlertConfig {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    @Builder.Default
    private Boolean enabled = true;

    @Column(name = "alert_email", length = 180)
    private String alertEmail;

    @Column(name = "alert_phone", length = 40)
    private String alertPhone;

    @Column(name = "email_enabled", nullable = false)
    @Builder.Default
    private Boolean emailEnabled = true;

    @Column(name = "sms_enabled", nullable = false)
    @Builder.Default
    private Boolean smsEnabled = true;

    @Column(name = "email_webhook_url_enc", columnDefinition = "TEXT")
    private String emailWebhookUrlEnc;

    @Column(name = "payment_failure_threshold", nullable = false)
    @Builder.Default
    private Integer paymentFailureThreshold = 3;

    @Column(name = "payment_failure_window_minutes", nullable = false)
    @Builder.Default
    private Integer paymentFailureWindowMinutes = 15;

    @Column(name = "cooldown_minutes", nullable = false)
    @Builder.Default
    private Integer cooldownMinutes = 10;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "updated_by_id")
    private User updatedBy;

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private LocalDateTime updatedAt = LocalDateTime.now();
}
