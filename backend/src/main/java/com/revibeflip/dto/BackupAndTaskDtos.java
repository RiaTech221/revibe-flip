package com.revibeflip.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * DTOs pour les sauvegardes, restaurations (double confirmation) et le suivi des tâches planifiées.
 */
public class BackupAndTaskDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MaintenanceBackupDto {
        private Long id;
        private String backupCode;
        private String triggerType;
        private String status;
        private String fileName;
        private Long sizeBytes;
        private String recordSummary;
        private String errorMessage;
        private String createdByName;
        private LocalDateTime createdAt;
        private LocalDateTime lastRestoredAt;
        private String lastRestoredByName;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RestoreBackupRequest {
        @AssertTrue(message = "La première confirmation est obligatoire.")
        private boolean confirmPrimary;

        @AssertTrue(message = "La seconde confirmation est obligatoire.")
        private boolean confirmSecondary;

        @NotBlank(message = "Veuillez saisir RESTAURER pour confirmer définitivement la restauration.")
        private String confirmationText;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RestoreBackupResultDto {
        private Long backupId;
        private String backupCode;
        private LocalDateTime restoredAt;
        private int restoredCategories;
        private int restoredPages;
        private int restoredFaqs;
        private int restoredTemplates;
        private boolean settingsRestored;
        private String message;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ScheduledTaskStatusDto {
        private String taskKey;
        private String label;
        private String description;
        private String cronExpression;
        private String scheduleLabel;
        private boolean canRunManually;
        private String lastStatus;
        private LocalDateTime lastRunAt;
        private Long lastDurationMs;
        private String lastResultMessage;
        private Long runCount;
    }
}
