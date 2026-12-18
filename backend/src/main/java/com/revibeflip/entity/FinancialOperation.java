package com.revibeflip.entity;

import com.revibeflip.entity.enums.FinancialOperationType;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Journal financier immuable (append-only) retraçant toutes les opérations financières.
 * Aucune suppression ni modification définitive n'est autorisée ; les erreurs passent par une opération corrective.
 */
@Entity
@Table(name = "financial_operations", indexes = {
        @Index(name = "idx_finop_order", columnList = "order_id"),
        @Index(name = "idx_finop_type", columnList = "operation_type"),
        @Index(name = "idx_finop_created", columnList = "created_at")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FinancialOperation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "operation_reference", nullable = false, unique = true, length = 100)
    private String operationReference;

    @Enumerated(EnumType.STRING)
    @Column(name = "operation_type", nullable = false, length = 40)
    private FinancialOperationType operationType;

    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(name = "order_id")
    private Long orderId;

    @Column(name = "order_number", length = 64)
    private String orderNumber;

    @Column(name = "payment_id")
    private Long paymentId;

    @Column(name = "buyer_id")
    private Long buyerId;

    @Column(name = "buyer_name", length = 150)
    private String buyerName;

    @Column(name = "seller_id")
    private Long sellerId;

    @Column(name = "seller_name", length = 150)
    private String sellerName;

    @Column(name = "actor_user_id")
    private Long actorUserId;

    @Column(name = "actor_name", nullable = false, length = 150)
    private String actorName;

    @Column(name = "actor_role", length = 40)
    private String actorRole;

    @Column(name = "status", nullable = false, length = 40)
    private String status;

    @Column(name = "wave_reference", length = 120)
    private String waveReference;

    @Column(name = "corrects_operation_id")
    private Long correctsOperationId;

    @Column(name = "justification", columnDefinition = "TEXT")
    private String justification;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    @PreUpdate
    public void preventModification() {
        throw new UnsupportedOperationException("Journal financier immuable : modification interdite. Créez une opération corrective.");
    }

    @PreRemove
    public void preventDeletion() {
        throw new UnsupportedOperationException("Journal financier immuable : suppression interdite.");
    }
}
