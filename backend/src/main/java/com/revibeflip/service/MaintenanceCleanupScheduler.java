package com.revibeflip.service;

import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Tâches automatiques de nettoyage (codes OTP expirés, anciens brouillons) et sauvegarde quotidienne.
 */
@Component
@RequiredArgsConstructor
public class MaintenanceCleanupScheduler {

    private final MaintenanceCleanupService cleanupService;

    @Scheduled(cron = "0 */30 * * * *")
    public void runExpiredOtpCleanup() {
        cleanupService.cleanupExpiredOtps();
    }

    @Scheduled(cron = "0 30 3 * * *")
    public void runOldDraftsCleanup() {
        cleanupService.cleanupOldDrafts();
    }

    @Scheduled(cron = "0 0 4 * * *")
    public void runDailyAutoBackup() {
        cleanupService.runDailyBackupTask(null);
    }
}
