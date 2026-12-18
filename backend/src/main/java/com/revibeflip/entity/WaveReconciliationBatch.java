package com.revibeflip.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Session/lot de rapprochement entre les écritures RevibeFlip et le relevé du compte Wave Business.
 */
@Entity
@Table(name = "wave_reconciliation_batches")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WaveReconciliationBatch {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "batch_reference", nullable = false, unique = true, length = 80)
    private String batchReference;

    @Column(name = "created_by_id")
    private Long createdById;

    @Column(name = "created_by_name", nullable = false, length = 150)
    private String createdByName;

    @Column(name = "period_start")
    private LocalDateTime periodStart;

    @Column(name = "period_end")
    private LocalDateTime periodEnd;

    @Column(name = "wave_reported_balance", precision = 14, scale = 2)
    private BigDecimal waveReportedBalance;

    @Column(name = "app_confirmed_payments_total", precision = 14, scale = 2)
    private BigDecimal appConfirmedPaymentsTotal;

    @Column(name = "total_wave_lines", nullable = false)
    @Builder.Default
    private Integer totalWaveLines = 0;

    @Column(name = "matched_count", nullable = false)
    @Builder.Default
    private Integer matchedCount = 0;

    @Column(name = "anomaly_count", nullable = false)
    @Builder.Default
    private Integer anomalyCount = 0;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
