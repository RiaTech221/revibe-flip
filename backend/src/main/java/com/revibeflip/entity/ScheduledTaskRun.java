package com.revibeflip.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Suivi persistant du planning et du dernier résultat d'exécution de chaque tâche automatique.
 */
@Entity
@Table(name = "maintenance_scheduled_tasks")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ScheduledTaskRun {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "task_key", nullable = false, unique = true, length = 80)
    private String taskKey;

    @Column(nullable = false, length = 160)
    private String label;

    @Column(length = 350)
    private String description;

    @Column(name = "cron_expression", nullable = false, length = 80)
    private String cronExpression;

    @Column(name = "schedule_label", nullable = false, length = 120)
    private String scheduleLabel;

    @Column(name = "can_run_manually", nullable = false)
    @Builder.Default
    private Boolean canRunManually = true;

    @Column(name = "last_status", nullable = false, length = 20)
    @Builder.Default
    private String lastStatus = "NEVER_RUN"; // SUCCESS | FAILED | SKIPPED | NEVER_RUN

    @Column(name = "last_run_at")
    private LocalDateTime lastRunAt;

    @Column(name = "last_duration_ms")
    private Long lastDurationMs;

    @Column(name = "last_result_message", length = 500)
    private String lastResultMessage;

    @Column(name = "run_count", nullable = false)
    @Builder.Default
    private Long runCount = 0L;

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private LocalDateTime updatedAt = LocalDateTime.now();

    @PreUpdate
    public void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
