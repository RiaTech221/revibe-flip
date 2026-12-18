package com.revibeflip.entity;

import com.revibeflip.entity.enums.DisputeDecisionType;
import com.revibeflip.entity.enums.DisputeReason;
import com.revibeflip.entity.enums.DisputeStatus;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Litige financier et commande ouvert par un acheteur.
 * Bloque le reversement normal au vendeur jusqu'à décision de l'administrateur.
 */
@Entity
@Table(name = "disputes")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Dispute {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_id", nullable = false)
    private Order order;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "payment_id")
    private Payment payment;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "opened_by_id", nullable = false)
    private User openedBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "seller_id", nullable = false)
    private User seller;

    @Column(name = "order_number", nullable = false, length = 64)
    private String orderNumber;

    @Column(name = "disputed_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal disputedAmount;

    @Enumerated(EnumType.STRING)
    @Column(name = "reason", nullable = false, length = 40)
    private DisputeReason reason;

    @Column(name = "description", nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(name = "proof_urls_json", columnDefinition = "TEXT")
    private String proofUrlsJson;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 40)
    @Builder.Default
    private DisputeStatus status = DisputeStatus.OPEN;

    @Column(name = "requested_info_message", columnDefinition = "TEXT")
    private String requestedInfoMessage;

    @Column(name = "buyer_additional_info", columnDefinition = "TEXT")
    private String buyerAdditionalInfo;

    @Column(name = "buyer_additional_proof_urls_json", columnDefinition = "TEXT")
    private String buyerAdditionalProofUrlsJson;

    @Enumerated(EnumType.STRING)
    @Column(name = "admin_decision", length = 40)
    private DisputeDecisionType adminDecision;

    @Column(name = "decision_justification", columnDefinition = "TEXT")
    private String decisionJustification;

    @Column(name = "decided_by_id")
    private Long decidedById;

    @Column(name = "decided_by_name", length = 150)
    private String decidedByName;

    @Column(name = "decided_at")
    private LocalDateTime decidedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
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
