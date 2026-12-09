package com.revibeflip.service;

import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Tâche planifiée quotidienne de suppression automatique des anciens messages (US-57).
 */
@Component
@RequiredArgsConstructor
public class MessageRetentionScheduler {

    private final MessageRetentionService messageRetentionService;

    @Scheduled(cron = "0 0 3 * * *")
    public void runDailyPurge() {
        messageRetentionService.purgeExpiredMessages();
    }
}
