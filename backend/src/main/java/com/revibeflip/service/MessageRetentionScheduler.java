package com.revibeflip.service;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Tâche planifiée quotidienne de suppression automatique des anciens messages (US-57).
 */
@Component
@RequiredArgsConstructor
public class MessageRetentionScheduler {

    private final MessageRetentionService messageRetentionService;

    @Autowired(required = false)
    private ScheduledTaskTrackerService scheduledTaskTrackerService;

    @Scheduled(cron = "0 0 3 * * *")
    public void runDailyPurge() {
        long start = System.currentTimeMillis();
        try {
            long deleted = messageRetentionService.purgeExpiredMessages();
            if (scheduledTaskTrackerService != null) {
                scheduledTaskTrackerService.recordRun(
                        ScheduledTaskTrackerService.TASK_MESSAGE_RETENTION_PURGE,
                        "SUCCESS",
                        deleted + " ancien(s) message(s) supprimé(s).",
                        System.currentTimeMillis() - start
                );
            }
        } catch (Exception ex) {
            if (scheduledTaskTrackerService != null) {
                scheduledTaskTrackerService.recordRun(
                        ScheduledTaskTrackerService.TASK_MESSAGE_RETENTION_PURGE,
                        "FAILED",
                        "Erreur : " + ex.getMessage(),
                        System.currentTimeMillis() - start
                );
            }
            throw ex;
        }
    }
}
