package com.revibeflip.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Métadonnées d'une sauvegarde de données créée manuellement ou automatiquement depuis l'espace Maintenance.
 */
@Entity
@Table(name = "maintenance_backups")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MaintenanceBackup {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "backup_code", nullable = false, unique = true, length = 60)
    private String backupCode;

    @Column(name = "trigger_type", nullable = false, length = 20)
    @Builder.Default
    private String triggerType = "MANUAL"; // MANUAL | SCHEDULED

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "COMPLETED"; // COMPLETED | FAILED

    @Column(name = "file_name", nullable = false, length = 255)
    private String fileName;

    @Column(name = "size_bytes", nullable = false)
    @Builder.Default
    private Long sizeBytes = 0L;

    @Column(name = "record_summary", length = 400)
    private String recordSummary;

    @Column(name = "error_message", length = 500)
    private String errorMessage;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "created_by_id")
    private User createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "last_restored_at")
    private LocalDateTime lastRestoredAt;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "last_restored_by_id")
    private User lastRestoredBy;
}
