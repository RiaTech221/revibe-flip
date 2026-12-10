package com.revibeflip.service;

import com.revibeflip.dto.MaintenanceDtos.*;
import com.revibeflip.entity.Order;
import com.revibeflip.entity.Payment;
import com.revibeflip.entity.RateLimitEntry;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.EscrowStatus;
import com.revibeflip.entity.enums.PaymentMethod;
import com.revibeflip.entity.enums.PaymentStatus;
import com.revibeflip.entity.enums.PayoutStatus;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.repository.PaymentRepository;
import com.revibeflip.repository.RateLimitEntryRepository;
import com.revibeflip.repository.RefreshTokenRepository;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.security.PersistentRateLimitService;
import com.revibeflip.sms.OtpRateLimiter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Service de maintenance opérationnelle : relance des virements bloqués,
 * déblocage OTP / rate-limit, révocation forcée de toutes les sessions et diagnostic système.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class MaintenanceService {

    private final PaymentRepository paymentRepository;
    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final RateLimitEntryRepository rateLimitEntryRepository;
    private final EscrowReleaseOperations escrowReleaseOperations;
    private final PaymentGateway paymentGateway;
    private final RefreshTokenService refreshTokenService;
    private final PersistentRateLimitService persistentRateLimitService;
    private final OtpRateLimiter otpRateLimiter;
    private final PlatformStatusService platformStatusService;
    private final PaymentReconciliationScheduler paymentReconciliationScheduler;
    private final SystemErrorTracker systemErrorTracker;
    private final AdminService adminService;

    @Transactional(readOnly = true)
    public MaintenanceOverviewDto getOverview(String userQuery) {
        LocalDateTime now = LocalDateTime.now();

        boolean dbOk = true;
        try {
            userRepository.count();
        } catch (Exception ex) {
            dbOk = false;
        }

        List<Payment> blockedPayments = paymentRepository.findBlockedEscrowPayouts();
        List<BlockedPayoutDto> blockedPayoutDtos = blockedPayments.stream()
                .map(p -> {
                    Order o = p.getOrder();
                    User seller = o != null ? o.getSeller() : null;
                    boolean retryable = p.getEscrowStatus() == EscrowStatus.LOCKED
                            && (p.getPayoutStatus() == PayoutStatus.FAILED
                            || p.getPayoutStatus() == PayoutStatus.MANUAL_REQUIRED
                            || p.getPayoutStatus() == PayoutStatus.NONE);
                    return BlockedPayoutDto.builder()
                            .paymentId(p.getId())
                            .orderId(o != null ? o.getId() : null)
                            .orderNumber(o != null ? o.getOrderNumber() : null)
                            .orderStatus(o != null && o.getStatus() != null ? o.getStatus().name() : null)
                            .payoutStatus(p.getPayoutStatus() != null ? p.getPayoutStatus().name() : PayoutStatus.NONE.name())
                            .escrowStatus(p.getEscrowStatus() != null ? p.getEscrowStatus().name() : null)
                            .paymentMethod(p.getPaymentMethod() != null ? p.getPaymentMethod().name() : null)
                            .sellerPayout(o != null ? o.getSellerPayout() : p.getAmount())
                            .sellerName(seller != null ? seller.getFullName() : "Vendeur inconnu")
                            .sellerPhone(seller != null ? seller.getPhone() : null)
                            .payoutReference(PaymentService.sanitizeAndTruncateRef(p.getPayoutReference()))
                            .retryable(retryable)
                            .createdAt(p.getCreatedAt())
                            .build();
                })
                .toList();

        List<RateLimitEntry> entries = persistentRateLimitService.listAllEntries();
        List<RateLimitEntryDto> entryDtos = entries.stream()
                .map(e -> RateLimitEntryDto.builder()
                        .id(e.getId())
                        .bucketKey(e.getBucketKey())
                        .requestCount(e.getRequestCount())
                        .windowStart(e.getWindowStart())
                        .lastSentAt(e.getLastSentAt())
                        .blockedUntil(e.getBlockedUntil())
                        .currentlyBlocked(e.getBlockedUntil() != null && e.getBlockedUntil().isAfter(now))
                        .updatedAt(e.getUpdatedAt())
                        .build())
                .toList();

        Set<String> activeBlockedKeys = new HashSet<>();
        for (RateLimitEntry e : entries) {
            if (e.getBlockedUntil() != null && e.getBlockedUntil().isAfter(now) && e.getBucketKey() != null) {
                activeBlockedKeys.add(e.getBucketKey().toLowerCase(Locale.ROOT));
            }
        }

        Map<Long, Long> sessionCountsByUser = new HashMap<>();
        for (Object[] row : refreshTokenRepository.countActiveSessionsGroupedByUser(now)) {
            if (row != null && row.length >= 2 && row[0] instanceof Long uid && row[1] instanceof Long cnt) {
                sessionCountsByUser.put(uid, cnt);
            }
        }

        List<User> allUsers = userRepository.findAll();
        List<MaintenanceUserDto> allUserDtos = new ArrayList<>();
        List<MaintenanceUserDto> blockedUserDtos = new ArrayList<>();
        String cleanQuery = userQuery != null ? userQuery.trim().toLowerCase(Locale.ROOT) : "";

        for (User u : allUsers) {
            MaintenanceUserDto dto = toMaintenanceUserDto(u, now, activeBlockedKeys, sessionCountsByUser.getOrDefault(u.getId(), 0L));
            if (Boolean.TRUE.equals(dto.getOtpBlocked())
                    || Boolean.TRUE.equals(dto.getLoginLocked())
                    || Boolean.TRUE.equals(dto.getRateLimited())) {
                blockedUserDtos.add(dto);
            }
            if (cleanQuery.isEmpty() || matchesUserQuery(u, cleanQuery)) {
                allUserDtos.add(dto);
            }
        }

        // Trier par sessions actives décroissantes puis id
        allUserDtos.sort(Comparator
                .comparingLong((MaintenanceUserDto u) -> u.getActiveSessionCount() != null ? u.getActiveSessionCount() : 0L)
                .reversed()
                .thenComparingLong(u -> u.getId() != null ? u.getId() : 0L));

        List<SystemErrorDto> recentErrors = systemErrorTracker.getRecentErrors().stream()
                .map(this::toErrorDto)
                .toList();

        long stalePending = paymentRepository.findByStatusAndCreatedAtBefore(
                PaymentStatus.INITIATED,
                now.minusMinutes(5)
        ).size();

        long activeSessionsTotal = refreshTokenRepository.countByRevokedFalseAndExpiresAtAfter(now);
        boolean maintenanceMode = platformStatusService.isMaintenanceMode();

        SystemHealthDto health = SystemHealthDto.builder()
                .databaseOk(dbOk)
                .maintenanceMode(maintenanceMode)
                .stalePendingPayments(stalePending)
                .blockedPayoutCount(blockedPayoutDtos.size())
                .blockedUsersCount(blockedUserDtos.size())
                .activeSessionsTotal(activeSessionsTotal)
                .recentErrorsCount(recentErrors.size())
                .build();

        return MaintenanceOverviewDto.builder()
                .health(health)
                .blockedPayouts(blockedPayoutDtos)
                .blockedUsers(blockedUserDtos)
                .users(allUserDtos.stream().limit(50).toList())
                .rateLimitEntries(entryDtos)
                .recentErrors(recentErrors)
                .build();
    }

    /**
     * Relance une libération de fonds bloquée en garantissant l'unicité (SEC-03 : 3 temps sans verrou HTTP).
     */
    public PayoutRetryResultDto retryBlockedPayout(Long orderId, User admin) {
        EscrowReleaseOperations.PayoutPreparation prep = escrowReleaseOperations.prepareAndLockRetryPayout(orderId);

        String serviceName = mapTransferService(prep.paymentMethod());
        PaymentGateway.TransferResult transferResult;
        try {
            transferResult = paymentGateway.initiateTransfer(
                    new PaymentGateway.TransferRequest(
                            prep.amount(),
                            prep.recipientPhone(),
                            serviceName,
                            prep.payoutReference()
                    )
            );
        } catch (Exception ex) {
            log.warn("Échec relance virement pour ref={}: {}",
                    PaymentService.sanitizeAndTruncateRef(prep.payoutReference()), ex.getMessage());
            systemErrorTracker.recordError(
                    "PAYMENT_PAYOUT_RETRY",
                    "MaintenanceService",
                    "Échec de relance de virement pour commande " + prep.orderNumber() + " : " + ex.getMessage(),
                    PaymentService.sanitizeAndTruncateRef(prep.payoutReference())
            );
            transferResult = new PaymentGateway.TransferResult(false, prep.payoutReference(), "FAILED", ex.getMessage());
        }

        escrowReleaseOperations.finalizePayout(prep.orderId(), prep.payoutReference(), transferResult.accepted());

        Payment refreshedPayment = paymentRepository.findByOrderId(orderId).orElse(null);
        String finalPayoutStatus = refreshedPayment != null && refreshedPayment.getPayoutStatus() != null
                ? refreshedPayment.getPayoutStatus().name()
                : PayoutStatus.MANUAL_REQUIRED.name();
        String finalEscrowStatus = refreshedPayment != null && refreshedPayment.getEscrowStatus() != null
                ? refreshedPayment.getEscrowStatus().name()
                : EscrowStatus.LOCKED.name();

        adminService.invalidateDashboardCache();
        adminService.logAdminAction(
                admin,
                "MAINTENANCE_PAYOUT_RETRY",
                "ORDER",
                String.valueOf(orderId),
                "Relance de libération de fonds pour commande " + prep.orderNumber()
                        + " (ref: " + PaymentService.sanitizeAndTruncateRef(prep.payoutReference())
                        + ", accepté: " + transferResult.accepted()
                        + ", statut payout: " + finalPayoutStatus + ")"
        );

        String msg = transferResult.accepted()
                ? "Libération des fonds relancée et acceptée avec succès pour la commande " + prep.orderNumber() + "."
                : "Relance refusée par le prestataire : les fonds restent protégés sous séquestre (" + finalPayoutStatus + ").";

        return PayoutRetryResultDto.builder()
                .orderId(prep.orderId())
                .orderNumber(prep.orderNumber())
                .payoutReference(PaymentService.sanitizeAndTruncateRef(prep.payoutReference()))
                .accepted(transferResult.accepted())
                .payoutStatus(finalPayoutStatus)
                .escrowStatus(finalEscrowStatus)
                .message(msg)
                .build();
    }

    /**
     * Débloque un utilisateur bloqué par le code OTP, les tentatives de connexion ou la limite de débit.
     */
    @Transactional
    public MaintenanceUserDto unblockUserOtpAndRateLimit(Long userId, String ipAddress, User admin) {
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable avec l'identifiant : " + userId));

        target.setOtpAttempts(0);
        target.setOtpCode(null);
        target.setOtpExpiresAt(null);
        target.setOtpLastSentAt(null);

        target.setResetOtpAttempts(0);
        target.setResetOtpCode(null);
        target.setResetOtpExpiresAt(null);
        target.setResetOtpLastSentAt(null);

        target.setFailedLoginAttempts(0);
        target.setLockedUntil(null);

        User saved = userRepository.save(target);

        List<String> identifiers = new ArrayList<>();
        if (saved.getPhone() != null && !saved.getPhone().isBlank()) {
            String phone = saved.getPhone().trim();
            identifiers.add(phone);
            if (phone.startsWith("+221") && phone.length() == 13) {
                identifiers.add(phone.substring(4));
            }
        }
        if (saved.getEmail() != null && !saved.getEmail().isBlank()) {
            identifiers.add(saved.getEmail().trim().toLowerCase(Locale.ROOT));
        }
        if (ipAddress != null && !ipAddress.isBlank()) {
            String cleanIp = ipAddress.trim();
            identifiers.add(cleanIp);
            persistentRateLimitService.clearEntriesMatchingSuffix(cleanIp);
        }

        otpRateLimiter.clearForIdentifiers(identifiers);

        adminService.logAdminAction(
                admin,
                "MAINTENANCE_UNBLOCK_USER",
                "USER",
                String.valueOf(userId),
                "Déblocage OTP / connexion / limite de débit pour " + saved.getFullName() + " (" + saved.getPhone() + ")"
                        + (ipAddress != null && !ipAddress.isBlank() ? " + IP " + ipAddress.trim() : "")
        );

        return toMaintenanceUserDto(
                saved,
                LocalDateTime.now(),
                Collections.emptySet(),
                refreshTokenRepository.countByUserIdAndRevokedFalseAndExpiresAtAfter(userId, LocalDateTime.now())
        );
    }

    @Transactional
    public void unblockRateLimitEntry(Long entryId, User admin) {
        RateLimitEntry entry = rateLimitEntryRepository.findById(entryId)
                .orElseThrow(() -> new IllegalArgumentException("Entrée de limitation introuvable : " + entryId));
        String bucketKey = entry.getBucketKey();
        persistentRateLimitService.clearById(entryId);

        adminService.logAdminAction(
                admin,
                "MAINTENANCE_UNBLOCK_RATE_LIMIT",
                "RATE_LIMIT",
                String.valueOf(entryId),
                "Levée manuelle de la limite de débit pour la clé : " + bucketKey
        );
    }

    /**
     * Force la déconnexion immédiate d'un utilisateur : révoque tous ses refresh tokens ET incrémente son tokenVersion JWT.
     */
    @Transactional
    public ForceLogoutResultDto forceLogoutUser(Long userId, User admin) {
        if (admin != null && admin.getId() != null && admin.getId().equals(userId)) {
            throw new IllegalArgumentException("Action interdite : vous ne pouvez pas forcer votre propre déconnexion depuis cet outil.");
        }

        User target = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable avec l'identifiant : " + userId));

        long activeRefreshCount = refreshTokenRepository.countByUserIdAndRevokedFalseAndExpiresAtAfter(userId, LocalDateTime.now());
        refreshTokenService.revokeAllForUser(target);

        int nextVersion = (target.getTokenVersion() != null ? target.getTokenVersion() : 0) + 1;
        target.setTokenVersion(nextVersion);
        userRepository.save(target);

        adminService.logAdminAction(
                admin,
                "MAINTENANCE_FORCE_LOGOUT",
                "USER",
                String.valueOf(userId),
                "Déconnexion forcée de " + target.getFullName() + " (" + target.getPhone() + ") — "
                        + activeRefreshCount + " session(s) refresh révoquée(s), tokenVersion=" + nextVersion
        );

        return ForceLogoutResultDto.builder()
                .userId(target.getId())
                .fullName(target.getFullName())
                .revokedRefreshTokens(activeRefreshCount)
                .newTokenVersion(nextVersion)
                .message("Toutes les sessions de " + target.getFullName() + " ont été révoquées immédiatement.")
                .build();
    }

    public void reconcilePendingPayments(User admin) {
        paymentReconciliationScheduler.pollStalePendingPayments();
        adminService.invalidateDashboardCache();
        adminService.logAdminAction(
                admin,
                "MAINTENANCE_RECONCILE_PAYMENTS",
                "PAYMENT",
                "BATCH",
                "Déclenchement manuel de la vérification des paiements en attente PayTech."
        );
    }

    public int clearSystemErrors(User admin) {
        int cleared = systemErrorTracker.clearErrors();
        adminService.logAdminAction(
                admin,
                "MAINTENANCE_CLEAR_ERRORS",
                "SYSTEM",
                "ERRORS",
                "Effacement de la file des erreurs système capturées (" + cleared + " entrée(s))."
        );
        return cleared;
    }

    public List<SystemErrorDto> getFilteredErrors(
            String level,
            String category,
            String query,
            LocalDate fromDate,
            LocalDate toDate
    ) {
        return systemErrorTracker.getRecentErrors(level, category, query, fromDate, toDate)
                .stream()
                .map(this::toErrorDto)
                .toList();
    }

    private SystemErrorDto toErrorDto(SystemErrorTracker.SystemErrorEvent err) {
        return SystemErrorDto.builder()
                .id(err.id())
                .level(err.level())
                .category(err.category())
                .source(err.source())
                .message(err.message())
                .trackingId(err.trackingId())
                .occurredAt(err.occurredAt())
                .build();
    }

    private MaintenanceUserDto toMaintenanceUserDto(User u, LocalDateTime now, Set<String> activeBlockedKeys, long activeSessionCount) {
        int otpAttempts = u.getOtpAttempts() != null ? u.getOtpAttempts() : 0;
        int resetOtpAttempts = u.getResetOtpAttempts() != null ? u.getResetOtpAttempts() : 0;
        int failedLoginAttempts = u.getFailedLoginAttempts() != null ? u.getFailedLoginAttempts() : 0;
        boolean loginLocked = u.getLockedUntil() != null && u.getLockedUntil().isAfter(now);
        boolean otpBlocked = otpAttempts >= 3 || resetOtpAttempts >= 3;

        boolean rateLimited = false;
        if (!activeBlockedKeys.isEmpty()) {
            String phone = u.getPhone() != null ? u.getPhone().trim().toLowerCase(Locale.ROOT) : "";
            String email = u.getEmail() != null ? u.getEmail().trim().toLowerCase(Locale.ROOT) : "";
            for (String key : activeBlockedKeys) {
                if ((!phone.isEmpty() && key.endsWith(":" + phone))
                        || (!email.isEmpty() && key.endsWith(":" + email))) {
                    rateLimited = true;
                    break;
                }
            }
        }

        return MaintenanceUserDto.builder()
                .id(u.getId())
                .fullName(u.getFullName())
                .phone(u.getPhone())
                .email(u.getEmail())
                .role(u.getRole() != null ? u.getRole().name() : null)
                .isVerified(Boolean.TRUE.equals(u.getIsVerified()))
                .isSuspended(Boolean.TRUE.equals(u.getIsSuspended()))
                .otpAttempts(otpAttempts)
                .resetOtpAttempts(resetOtpAttempts)
                .failedLoginAttempts(failedLoginAttempts)
                .lockedUntil(u.getLockedUntil())
                .otpBlocked(otpBlocked)
                .loginLocked(loginLocked)
                .rateLimited(rateLimited)
                .tokenVersion(u.getTokenVersion() != null ? u.getTokenVersion() : 0)
                .activeSessionCount(activeSessionCount)
                .build();
    }

    private boolean matchesUserQuery(User u, String q) {
        return (u.getFullName() != null && u.getFullName().toLowerCase(Locale.ROOT).contains(q))
                || (u.getPhone() != null && u.getPhone().toLowerCase(Locale.ROOT).contains(q))
                || (u.getEmail() != null && u.getEmail().toLowerCase(Locale.ROOT).contains(q));
    }

    private String mapTransferService(PaymentMethod method) {
        if (method == null) return "Orange Money Senegal";
        return switch (method) {
            case WAVE -> "Wave Senegal";
            case ORANGE_MONEY -> "Orange Money Senegal";
            case FREE_MONEY -> "Free Money Senegal";
        };
    }
}
