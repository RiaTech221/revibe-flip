package com.revibeflip.entity;

import com.revibeflip.entity.enums.AnomalyStatus;
import com.revibeflip.entity.enums.ReconciliationAnomalyType;
import com.revibeflip.entity.enums.WaveStatementDirection;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Anomalie détectée lors du rapprochement entre RevibeFlip et Wave Business.
 */
@Entity
@Table(name = "reconciliation_anomalies")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReconciliationAnomaly {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "batch_id", nullable = false)
    private WaveReconciliationBatch batch;

    @Enumerated(EnumType.STRING)
    @Column(name = "anomaly_type", nullable = false, length = 50)
    private ReconciliationAnomalyType anomalyType;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    @Builder.Default
    private AnomalyStatus status = AnomalyStatus.OPEN;

    @Enumerated(EnumType.STRING)
    @Column(name = "direction", length = 30)
    private WaveStatementDirection direction;

    @Column(name = "wave_reference", length = 120)
    private String waveReference;

    @Column(name = "wave_amount", precision = 12, scale = 2)
    private BigDecimal waveAmount;

    @Column(name = "wave_counterparty_phone", length = 40)
    private String waveCounterpartyPhone;

    @Column(name = "wave_transaction_date")
    private LocalDateTime waveTransactionDate;

    @Column(name = "order_id")
    private Long orderId;

    @Column(name = "order_number", length = 64)
    private String orderNumber;

    @Column(name = "payment_id")
    private Long paymentId;

    @Column(name = "seller_payout_id")
    private Long sellerPayoutId;

    @Column(name = "expected_amount", precision = 12, scale = 2)
    private BigDecimal expectedAmount;

    @Column(name = "amount_gap", precision = 12, scale = 2)
    private BigDecimal amountGap;

    @Column(name = "description", nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(name = "resolution_notes", columnDefinition = "TEXT")
    private String resolutionNotes;

    @Column(name = "resolved_by_id")
    private Long resolvedById;

    @Column(name = "resolved_by_name", length = 150)
    private String resolvedByName;

    @Column(name = "resolved_at")
    private LocalDateTime resolvedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
