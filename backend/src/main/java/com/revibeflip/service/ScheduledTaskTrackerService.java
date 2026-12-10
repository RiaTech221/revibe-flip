package com.revibeflip.service;

import com.revibeflip.dto.BackupAndTaskDtos.ScheduledTaskStatusDto;
import com.revibeflip.entity.ScheduledTaskRun;
import com.revibeflip.repository.ScheduledTaskRunRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * Registre central du planning et du dernier résultat d'exécution des tâches automatiques.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ScheduledTaskTrackerService {

    public static final String TASK_CLEANUP_EXPIRED_OTPS = "CLEANUP_EXPIRED_OTPS";
    public static final String TASK_CLEANUP_OLD_DRAFTS = "CLEANUP_OLD_DRAFTS";
    public static final String TASK_DAILY_AUTO_BACKUP = "DAILY_AUTO_BACKUP";
    public static final String TASK_MESSAGE_RETENTION_PURGE = "MESSAGE_RETENTION_PURGE";
    public static final String TASK_PAYMENT_POLLING = "PAYMENT_POLLING";
    public static final String TASK_LEDGER_RECONCILIATION = "LEDGER_RECONCILIATION";
    public static final String TASK_OFFER_RESERVATION_EXPIRY = "OFFER_RESERVATION_EXPIRY";
    public static final String TASK_ORDER_AUTO_CONFIRM = "ORDER_AUTO_CONFIRM";
    public static final String TASK_RATE_LIMIT_CLEANUP = "RATE_LIMIT_CLEANUP";

    private record TaskDefinition(
            String key,
            String label,
            String description,
            String cronExpression,
            String scheduleLabel,
            boolean canRunManually
    ) {}

    private static final List<TaskDefinition> DEFINITIONS = List.of(
            new TaskDefinition(
                    TASK_CLEANUP_EXPIRED_OTPS,
                    "Supprimer les codes OTP expirés",
                    "Efface les codes OTP d'inscription/réinitialisation expirés et purge les jetons refresh périmés.",
                    "0 */30 * * * *",
                    "Toutes les 30 minutes",
                    true
            ),
            new TaskDefinition(
                    TASK_CLEANUP_OLD_DRAFTS,
                    "Nettoyer les anciens brouillons",
                    "Supprime les annonces restées en brouillon depuis plus de 30 jours sans commande ni conversation.",
                    "0 30 3 * * *",
                    "Tous les jours à 03h30",
                    true
            ),
            new TaskDefinition(
                    TASK_DAILY_AUTO_BACKUP,
                    "Sauvegarde automatique quotidienne",
                    "Crée une sauvegarde compressée des paramètres, catégories, pages CMS, FAQ et modèles de textes.",
                    "0 0 4 * * *",
                    "Tous les jours à 04h00",
                    true
            ),
            new TaskDefinition(
                    TASK_MESSAGE_RETENTION_PURGE,
                    "Purge des anciens messages",
                    "Supprime les messages expirés selon la politique de rétention configurée (hors litiges).",
                    "0 0 3 * * *",
                    "Tous les jours à 03h00",
                    true
            ),
            new TaskDefinition(
                    TASK_PAYMENT_POLLING,
                    "Vérification paiements PayTech en attente",
                    "Interroge PayTech pour les paiements INITIATED depuis plus de 5 minutes.",
                    "fixedDelay=300s",
                    "Toutes les 5 minutes",
                    true
            ),
            new TaskDefinition(
                    TASK_LEDGER_RECONCILIATION,
                    "Réconciliation quotidienne du grand livre",
                    "Compare les paiements réussis et remboursés au total du grand livre immuable.",
                    "0 0 2 * * *",
                    "Tous les jours à 02h00",
                    true
            ),
            new TaskDefinition(
                    TASK_OFFER_RESERVATION_EXPIRY,
                    "Expiration des offres et réservations",
                    "Expire les offres dépassées et libère les articles dont le délai de paiement a expiré.",
                    "fixedRate=60s",
                    "Toutes les minutes",
                    true
            ),
            new TaskDefinition(
                    TASK_ORDER_AUTO_CONFIRM,
                    "Confirmation automatique des commandes livrées",
                    "Libère automatiquement le séquestre lorsque le délai de réclamation après livraison est écoulé.",
                    "0 0 * * * *",
                    "Toutes les heures",
                    true
            ),
            new TaskDefinition(
                    TASK_RATE_LIMIT_CLEANUP,
                    "Nettoyage des limites de débit expirées",
                    "Supprime les entrées persistantes de rate-limiting âgées de plus de 24 heures.",
                    "fixedDelay=3600s",
                    "Toutes les heures",
                    true
            )
    );

    private static final Map<String, TaskDefinition> DEFINITION_MAP = DEFINITIONS.stream()
            .collect(Collectors.toMap(TaskDefinition::key, d -> d, (a, b) -> a, LinkedHashMap::new));

    private final ScheduledTaskRunRepository taskRunRepository;
    private volatile boolean seeded = false;

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void onApplicationReady() {
        ensureSeeded();
    }

    @Transactional
    public List<ScheduledTaskStatusDto> getAllTasks() {
        ensureSeeded();
        Map<String, ScheduledTaskRun> byKey = taskRunRepository.findAll().stream()
                .collect(Collectors.toMap(ScheduledTaskRun::getTaskKey, t -> t, (a, b) -> a));

        return DEFINITIONS.stream()
                .map(def -> {
                    ScheduledTaskRun entity = byKey.get(def.key());
                    if (entity == null) {
                        return ScheduledTaskStatusDto.builder()
                                .taskKey(def.key())
                                .label(def.label())
                                .description(def.description())
                                .cronExpression(def.cronExpression())
                                .scheduleLabel(def.scheduleLabel())
                                .canRunManually(def.canRunManually())
                                .lastStatus("NEVER_RUN")
                                .runCount(0L)
                                .build();
                    }
                    return toDto(entity);
                })
                .toList();
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public synchronized ScheduledTaskStatusDto recordRun(String taskKey, String status, String resultMessage, long durationMs) {
        TaskDefinition def = DEFINITION_MAP.get(taskKey);
        ScheduledTaskRun entity = taskRunRepository.findByTaskKey(taskKey)
                .orElseGet(() -> ScheduledTaskRun.builder()
                        .taskKey(taskKey)
                        .label(def != null ? def.label() : taskKey)
                        .description(def != null ? def.description() : "")
                        .cronExpression(def != null ? def.cronExpression() : "")
                        .scheduleLabel(def != null ? def.scheduleLabel() : "")
                        .canRunManually(def == null || def.canRunManually())
                        .runCount(0L)
                        .build());

        LocalDateTime now = LocalDateTime.now();
        entity.setLastStatus(status);
        entity.setLastRunAt(now);
        entity.setLastDurationMs(Math.max(0L, durationMs));
        entity.setLastResultMessage(truncate(resultMessage, 480));
        entity.setRunCount((entity.getRunCount() != null ? entity.getRunCount() : 0L) + 1L);
        entity.setUpdatedAt(now);

        return toDto(taskRunRepository.save(entity));
    }

    public void evictSeedFlag() {
        seeded = false;
    }

    private synchronized void ensureSeeded() {
        if (seeded && taskRunRepository.count() >= DEFINITIONS.size()) {
            return;
        }
        for (TaskDefinition def : DEFINITIONS) {
            try {
                if (taskRunRepository.findByTaskKey(def.key()).isEmpty()) {
                    taskRunRepository.saveAndFlush(ScheduledTaskRun.builder()
                            .taskKey(def.key())
                            .label(def.label())
                            .description(def.description())
                            .cronExpression(def.cronExpression())
                            .scheduleLabel(def.scheduleLabel())
                            .canRunManually(def.canRunManually())
                            .lastStatus("NEVER_RUN")
                            .lastResultMessage("En attente de la première exécution")
                            .runCount(0L)
                            .updatedAt(LocalDateTime.now())
                            .build());
                }
            } catch (DataIntegrityViolationException ignored) {
                // Concurrency guard when a scheduled job inserts the row first
            }
        }
        seeded = true;
    }

    private ScheduledTaskStatusDto toDto(ScheduledTaskRun entity) {
        return ScheduledTaskStatusDto.builder()
                .taskKey(entity.getTaskKey())
                .label(entity.getLabel())
                .description(entity.getDescription())
                .cronExpression(entity.getCronExpression())
                .scheduleLabel(entity.getScheduleLabel())
                .canRunManually(Boolean.TRUE.equals(entity.getCanRunManually()))
                .lastStatus(entity.getLastStatus())
                .lastRunAt(entity.getLastRunAt())
                .lastDurationMs(entity.getLastDurationMs())
                .lastResultMessage(entity.getLastResultMessage())
                .runCount(entity.getRunCount())
                .build();
    }

    private String truncate(String val, int max) {
        if (val == null) return null;
        return val.length() <= max ? val : val.substring(0, max - 3) + "...";
    }
}
