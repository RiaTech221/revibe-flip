package com.revibeflip.service;

import com.revibeflip.dto.BackupAndTaskDtos.MaintenanceBackupDto;
import com.revibeflip.dto.BackupAndTaskDtos.ScheduledTaskStatusDto;
import com.revibeflip.entity.Product;
import com.revibeflip.entity.ProductImage;
import com.revibeflip.entity.User;
import com.revibeflip.repository.OtpChallengeRepository;
import com.revibeflip.repository.ProductRepository;
import com.revibeflip.repository.RefreshTokenRepository;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.security.PersistentRateLimitService;
import com.revibeflip.service.storage.ImageCleanupService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

/**
 * Exécute les tâches de nettoyage automatique (codes OTP expirés, anciens brouillons)
 * et permet au Mainteneur d'exécuter manuellement n'importe quelle tâche planifiée.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class MaintenanceCleanupService {

    private static final int DRAFT_RETENTION_DAYS = 30;

    private final UserRepository userRepository;
    private final OtpChallengeRepository otpChallengeRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final ProductRepository productRepository;
    private final ScheduledTaskTrackerService trackerService;
    private final BackupService backupService;
    private final MessageRetentionService messageRetentionService;
    private final PaymentReconciliationScheduler paymentReconciliationScheduler;
    private final ChatOfferService chatOfferService;
    private final OrderAutoConfirmScheduler orderAutoConfirmScheduler;
    private final PersistentRateLimitService persistentRateLimitService;
    private final AdminService adminService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ImageCleanupService imageCleanupService;

    @Transactional
    public ScheduledTaskStatusDto cleanupExpiredOtps() {
        long start = System.currentTimeMillis();
        try {
            LocalDateTime now = LocalDateTime.now();

            List<User> expiredVerify = userRepository.findUsersWithExpiredVerificationOtp(now);
            for (User u : expiredVerify) {
                u.setOtpCode(null);
                u.setOtpExpiresAt(null);
                u.setOtpAttempts(0);
            }
            if (!expiredVerify.isEmpty()) {
                userRepository.saveAll(expiredVerify);
            }

            List<User> expiredReset = userRepository.findUsersWithExpiredResetOtp(now);
            for (User u : expiredReset) {
                u.setResetOtpCode(null);
                u.setResetOtpExpiresAt(null);
                u.setResetOtpAttempts(0);
            }
            if (!expiredReset.isEmpty()) {
                userRepository.saveAll(expiredReset);
            }

            // Défis OTP d'inscription expirés (comptes jamais créés) : purge directe
            long purgedChallenges = otpChallengeRepository.deleteByOtpExpiresAtBefore(now.minusHours(1));

            refreshTokenRepository.deleteByExpiresAtBefore(now);

            String summary = String.format(
                    "%d code(s) OTP d'inscription et %d code(s) OTP de réinitialisation expirés supprimés, %d défi(s) OTP purgé(s).",
                    expiredVerify.size(), expiredReset.size(), purgedChallenges
            );
            return trackerService.recordRun(
                    ScheduledTaskTrackerService.TASK_CLEANUP_EXPIRED_OTPS,
                    "SUCCESS",
                    summary,
                    System.currentTimeMillis() - start
            );
        } catch (Exception ex) {
            log.error("Erreur lors du nettoyage des OTP expirés: {}", ex.getMessage(), ex);
            return trackerService.recordRun(
                    ScheduledTaskTrackerService.TASK_CLEANUP_EXPIRED_OTPS,
                    "FAILED",
                    "Erreur : " + ex.getMessage(),
                    System.currentTimeMillis() - start
            );
        }
    }

    @Transactional
    public ScheduledTaskStatusDto cleanupOldDrafts() {
        long start = System.currentTimeMillis();
        try {
            LocalDateTime cutoff = LocalDateTime.now().minusDays(DRAFT_RETENTION_DAYS);
            List<Product> oldDrafts = productRepository.findAbandonedDraftsOlderThan(cutoff);
            int deletedCount = oldDrafts.size();
            if (!oldDrafts.isEmpty()) {
                List<String> draftImageUrls = oldDrafts.stream()
                        .filter(p -> p.getImages() != null)
                        .flatMap(p -> p.getImages().stream())
                        .map(ProductImage::getImageUrl)
                        .toList();
                productRepository.deleteAll(oldDrafts);
                if (imageCleanupService != null) {
                    imageCleanupService.scheduleDeleteAll(draftImageUrls);
                }
            }

            String summary = deletedCount == 0
                    ? "Aucun ancien brouillon (> 30 jours) à nettoyer."
                    : deletedCount + " ancien(s) brouillon(s) d'annonces (> 30 jours) supprimé(s).";

            return trackerService.recordRun(
                    ScheduledTaskTrackerService.TASK_CLEANUP_OLD_DRAFTS,
                    "SUCCESS",
                    summary,
                    System.currentTimeMillis() - start
            );
        } catch (Exception ex) {
            log.error("Erreur lors du nettoyage des anciens brouillons: {}", ex.getMessage(), ex);
            return trackerService.recordRun(
                    ScheduledTaskTrackerService.TASK_CLEANUP_OLD_DRAFTS,
                    "FAILED",
                    "Erreur : " + ex.getMessage(),
                    System.currentTimeMillis() - start
            );
        }
    }

    @Transactional
    public ScheduledTaskStatusDto runDailyBackupTask(User admin) {
        long start = System.currentTimeMillis();
        try {
            MaintenanceBackupDto created = backupService.createBackup(
                    admin != null ? "MANUAL" : "SCHEDULED",
                    admin
            );
            String summary = "Sauvegarde " + created.getBackupCode() + " créée (" + created.getRecordSummary() + ").";
            return trackerService.recordRun(
                    ScheduledTaskTrackerService.TASK_DAILY_AUTO_BACKUP,
                    "SUCCESS",
                    summary,
                    System.currentTimeMillis() - start
            );
        } catch (Exception ex) {
            return trackerService.recordRun(
                    ScheduledTaskTrackerService.TASK_DAILY_AUTO_BACKUP,
                    "FAILED",
                    "Échec sauvegarde : " + ex.getMessage(),
                    System.currentTimeMillis() - start
            );
        }
    }

    @Transactional
    public ScheduledTaskStatusDto runTaskManually(String taskKey, User admin) {
        long start = System.currentTimeMillis();
        String normalizedKey = taskKey != null ? taskKey.trim().toUpperCase(Locale.ROOT) : "";
        ScheduledTaskStatusDto result;

        switch (normalizedKey) {
            case ScheduledTaskTrackerService.TASK_CLEANUP_EXPIRED_OTPS -> result = cleanupExpiredOtps();
            case ScheduledTaskTrackerService.TASK_CLEANUP_OLD_DRAFTS -> result = cleanupOldDrafts();
            case ScheduledTaskTrackerService.TASK_DAILY_AUTO_BACKUP -> result = runDailyBackupTask(admin);
            case ScheduledTaskTrackerService.TASK_MESSAGE_RETENTION_PURGE -> {
                long purged = messageRetentionService.purgeExpiredMessages();
                result = trackerService.recordRun(
                        normalizedKey,
                        "SUCCESS",
                        purged + " ancien(s) message(s) purgé(s).",
                        System.currentTimeMillis() - start
                );
            }
            case ScheduledTaskTrackerService.TASK_PAYMENT_POLLING -> {
                paymentReconciliationScheduler.pollStalePendingPayments();
                result = trackerService.recordRun(
                        normalizedKey,
                        "SUCCESS",
                        "Vérification des paiements PayTech en attente exécutée.",
                        System.currentTimeMillis() - start
                );
            }
            case ScheduledTaskTrackerService.TASK_LEDGER_RECONCILIATION -> {
                paymentReconciliationScheduler.dailyLedgerReconciliation();
                result = trackerService.recordRun(
                        normalizedKey,
                        "SUCCESS",
                        "Réconciliation du grand livre exécutée.",
                        System.currentTimeMillis() - start
                );
            }
            case ScheduledTaskTrackerService.TASK_OFFER_RESERVATION_EXPIRY -> {
                chatOfferService.processExpirations();
                result = trackerService.recordRun(
                        normalizedKey,
                        "SUCCESS",
                        "Vérification des offres et réservations expirées exécutée.",
                        System.currentTimeMillis() - start
                );
            }
            case ScheduledTaskTrackerService.TASK_ORDER_AUTO_CONFIRM -> {
                orderAutoConfirmScheduler.autoConfirmDeliveredOrders();
                result = trackerService.recordRun(
                        normalizedKey,
                        "SUCCESS",
                        "Vérification d'auto-confirmation des commandes livrées exécutée.",
                        System.currentTimeMillis() - start
                );
            }
            case ScheduledTaskTrackerService.TASK_RATE_LIMIT_CLEANUP -> {
                persistentRateLimitService.purgeExpiredEntries();
                result = trackerService.recordRun(
                        normalizedKey,
                        "SUCCESS",
                        "Nettoyage des limites de débit expirées exécuté.",
                        System.currentTimeMillis() - start
                );
            }
            default -> throw new IllegalArgumentException("Tâche planifiée inconnue : " + taskKey);
        }

        if (admin != null) {
            adminService.logAdminAction(
                    admin,
                    "MAINTENANCE_TASK_RUN",
                    "SCHEDULED_TASK",
                    normalizedKey,
                    "Exécution manuelle de la tâche '" + result.getLabel() + "' : " + result.getLastResultMessage()
            );
        }
        return result;
    }
}
