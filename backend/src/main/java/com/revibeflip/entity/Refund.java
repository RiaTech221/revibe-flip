package com.revibeflip.entity;

import com.revibeflip.entity.enums.RefundStatus;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Suivi complet d'un remboursement manuel Wave Business lié à une commande et son paiement initial.
 */
@Entity
@Table(name = "refunds")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Refund {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_id", nullable = false)
    private Order order;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "payment_id", nullable = false)
    private Payment payment;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "dispute_id")
    private Dispute dispute;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "buyer_id", nullable = false)
    private User buyer;

    @Column(name = "order_number", nullable = false, length = 64)
    private String orderNumber;

    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    @Builder.Default
    private RefundStatus status = RefundStatus.AUTHORIZED;

    @Column(name = "reason", nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Column(name = "authorized_by_id", nullable = false)
    private Long authorizedById;

    @Column(name = "authorized_by_name", nullable = false, length = 150)
    private String authorizedByName;

    @Column(name = "authorized_at", nullable = false)
    @Builder.Default
    private LocalDateTime authorizedAt = LocalDateTime.now();

    @Column(name = "prepared_by_id")
    private Long preparedById;

    @Column(name = "prepared_by_name", length = 150)
    private String preparedByName;

    @Column(name = "prepared_at")
    private LocalDateTime preparedAt;

    @Column(name = "wave_refund_reference", length = 120)
    private String waveRefundReference;

    @Column(name = "refund_date")
    private LocalDateTime refundDate;

    @Column(name = "proof_image_url", length = 500)
    private String proofImageUrl;

    @Column(name = "operator_user_id")
    private Long operatorUserId;

    @Column(name = "operator_name", length = 150)
    private String operatorName;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
