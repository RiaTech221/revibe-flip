package com.revibeflip.service;

import com.revibeflip.dto.MaintainerAlertDtos.*;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.NotificationType;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.repository.*;
import com.revibeflip.security.SecretCryptoService;
import com.revibeflip.sms.SmsProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

/**
 * Service de détection d'incidents critiques et d'envoi d'alertes au Mainteneur
 * (Email et/ou SMS) lorsqu'un service tombe ou que les paiements échouent de façon répétée.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class MaintainerAlertService {

    public static final String ALERT_SERVICE_DOWN = "SERVICE_DOWN";
    public static final String ALERT_PAYMENT_FAILURES = "PAYMENT_FAILURES";
    public static final String ALERT_TEST = "TEST_ALERT";

    public static final String SEVERITY_CRITICAL = "CRITICAL";
    public static final String SEVERITY_WARN = "WARN";

    private static final int MAX_MEMORY_ALERTS = 100;

    private final MaintainerAlertConfigRepository configRepository;
    private final MaintainerAlertEventRepository eventRepository;
    private final PlatformSettingRepository platformSettingRepository;
    private final UserRepository userRepository;
    private final NotificationRepository notificationRepository;
    private final AdminActionLogRepository adminActionLogRepository;
    private final SecretCryptoService secretCryptoService;
    private final SmsProvider smsProvider;
    private final MaintainerEmailDispatcher emailDispatcher;
    private final SystemErrorTracker systemErrorTracker;
    private final JdbcTemplate jdbcTemplate;

    @Value("${revibeflip.alerts.email:}")
    private String defaultAlertEmail;

    @Value("${revibeflip.alerts.phone:}")
    private String defaultAlertPhone;

    @Value("${revibeflip.alerts.email-webhook-url:}")
    private String defaultEmailWebhookUrl;

    private final ConcurrentLinkedDeque<LocalDateTime> recentPaymentFailures = new ConcurrentLinkedDeque<>();
    private final ConcurrentHashMap<String, LocalDateTime> lastAlertSentByKey = new ConcurrentHashMap<>();
    private final ConcurrentLinkedDeque<AlertEventDto> inMemoryFallbackEvents = new ConcurrentLinkedDeque<>();

    /**
     * Enregistre un échec de paiement ou de versement et déclenche une alerte
     * si le seuil d'échecs sur la fenêtre glissante est atteint.
     */
    public void recordPaymentFailure(String reference, String details, String trackingId) {
        String safeRef = reference != null && !reference.isBlank() ? reference : "INCONNU";
        String safeTracking = normalizeTrackingId(trackingId);
        ResolvedConfig cfg = resolveConfig();

        LocalDateTime now = LocalDateTime.now();
        recentPaymentFailures.addLast(now);

        LocalDateTime cutoff = now.minusMinutes(cfg.paymentFailureWindowMinutes());
        while (true) {
            LocalDateTime head = recentPaymentFailures.peekFirst();
            if (head == null || !head.isBefore(cutoff)) {
                break;
            }
            recentPaymentFailures.pollFirst();
        }

        int failureCount = recentPaymentFailures.size();
        log.warn("Échec paiement suivi ({}/{} sur {} min) [ref={}, trackingId={}]: {}",
                failureCount, cfg.paymentFailureThreshold(), cfg.paymentFailureWindowMinutes(), safeRef, safeTracking, details);

        if (!cfg.enabled() || failureCount < cfg.paymentFailureThreshold()) {
            return;
        }

        if (isInCooldown("PAYMENT_FAILURES", cfg.cooldownMinutes(), now)) {
            return;
        }

        String title = "Alerte paiements : " + failureCount + " échecs détectés";
        String body = "[ReVibe FliP] " + failureCount + " échecs de paiement/virement sur les "
                + cfg.paymentFailureWindowMinutes() + " dernières minutes. Dernière réf: "
                + safeRef + ". Motif: " + truncate(details, 180) + " (Suivi: " + safeTracking + ")";

        systemErrorTracker.recordError(
                SystemErrorTracker.LEVEL_CRITICAL,
                "PAYMENT_ALERT",
                "MaintainerAlertService",
                body,
                safeTracking
        );

        dispatchAlert(cfg, ALERT_PAYMENT_FAILURES, SEVERITY_CRITICAL, title, body, safeTracking, "AUTO");
        lastAlertSentByKey.put("PAYMENT_FAILURES", now);
    }

    /**
     * Déclenche une alerte immédiate lorsqu'un service essentiel tombe (Base de données, PayTech, SMS, etc.).
     */
    public void recordServiceDown(String serviceName, String reason, String trackingId) {
        String safeService = serviceName != null && !serviceName.isBlank()
                ? serviceName.trim().toUpperCase(Locale.ROOT)
                : "SYSTEM";
        String safeTracking = normalizeTrackingId(trackingId);
        String safeReason = truncate(reason != null ? reason : "Service indisponible", 220);
        ResolvedConfig cfg = resolveConfig();

        systemErrorTracker.recordError(
                SystemErrorTracker.LEVEL_CRITICAL,
                "SERVICE_DOWN",
                safeService,
                "Service indisponible (" + safeService + ") : " + safeReason,
                safeTracking
        );

        if (!cfg.enabled()) {
            return;
        }

        LocalDateTime now = LocalDateTime.now();
        String key = "SERVICE_DOWN:" + safeService;
        if (isInCooldown(key, cfg.cooldownMinutes(), now)) {
            return;
        }

        String title = "Service indisponible : " + safeService;
        String body = "[ReVibe FliP] Alerte critique — le service " + safeService + " est tombé ou injoignable. "
                + "Détail: " + safeReason + " (Suivi: " + safeTracking + ")";

        dispatchAlert(cfg, ALERT_SERVICE_DOWN, SEVERITY_CRITICAL, title, body, safeTracking, "AUTO");
        lastAlertSentByKey.put(key, now);
    }

    /**
     * Sonde planifiée toutes les 60 secondes pour vérifier l'accessibilité de la base de données.
     */
    @Scheduled(fixedDelay = 60_000)
    public void monitorSystemHealth() {
        evaluateDatabaseHealth();
    }

    public boolean evaluateDatabaseHealth() {
        try {
            Integer res = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            if (res != null && res == 1) {
                return true;
            }
            recordServiceDown("DATABASE", "La sonde SQL SELECT 1 n'a retourné aucun résultat.", null);
            return false;
        } catch (Exception ex) {
            recordServiceDown("DATABASE", "Base de données inaccessible : " + ex.getMessage(), null);
            return false;
        }
    }

    public AlertConfigDto getConfigDto() {
        ResolvedConfig cfg = resolveConfig();
        return toConfigDto(cfg);
    }

    @Transactional
    public AlertConfigDto updateConfig(UpdateAlertConfigRequest req, User admin) {
        MaintainerAlertConfig entity = configRepository.findFirstByOrderByIdAsc()
                .orElseGet(MaintainerAlertConfig::new);

        if (req.getEnabled() != null) {
            entity.setEnabled(req.getEnabled());
        }
        if (req.getAlertEmail() != null) {
            entity.setAlertEmail(blankToNull(req.getAlertEmail()));
        }
        if (req.getAlertPhone() != null) {
            entity.setAlertPhone(blankToNull(req.getAlertPhone()));
        }
        if (req.getEmailEnabled() != null) {
            entity.setEmailEnabled(req.getEmailEnabled());
        }
        if (req.getSmsEnabled() != null) {
            entity.setSmsEnabled(req.getSmsEnabled());
        }
        if (req.getEmailWebhookUrl() != null && !req.getEmailWebhookUrl().isBlank()) {
            entity.setEmailWebhookUrlEnc(secretCryptoService.encrypt(req.getEmailWebhookUrl().trim()));
        }
        if (req.getPaymentFailureThreshold() != null) {
            entity.setPaymentFailureThreshold(req.getPaymentFailureThreshold());
        }
        if (req.getPaymentFailureWindowMinutes() != null) {
            entity.setPaymentFailureWindowMinutes(req.getPaymentFailureWindowMinutes());
        }
        if (req.getCooldownMinutes() != null) {
            entity.setCooldownMinutes(req.getCooldownMinutes());
        }

        entity.setUpdatedBy(admin);
        entity.setUpdatedAt(LocalDateTime.now());
        configRepository.save(entity);

        logMaintainerAudit(
                admin,
                "MAINTENANCE_ALERT_CONFIG_UPDATE",
                "SYSTEM",
                "ALERTS",
                "Mise à jour de la configuration d'alertes (enabled=" + entity.getEnabled()
                        + ", email=" + Boolean.TRUE.equals(entity.getEmailEnabled())
                        + ", sms=" + Boolean.TRUE.equals(entity.getSmsEnabled())
                        + ", seuilPaiement=" + entity.getPaymentFailureThreshold() + ")."
        );

        return getConfigDto();
    }

    public List<AlertEventDto> getRecentAlerts() {
        try {
            List<MaintainerAlertEvent> dbEvents = eventRepository.findTop50ByOrderByCreatedAtDesc();
            if (!dbEvents.isEmpty()) {
                return dbEvents.stream().map(this::toEventDto).toList();
            }
        } catch (Exception ex) {
            log.warn("Lecture DB maintainer_alert_events indisponible, repli mémoire : {}", ex.getMessage());
        }
        return new ArrayList<>(inMemoryFallbackEvents);
    }

    public AlertEventDto sendTestAlert(SendTestAlertRequest request, User admin) {
        ResolvedConfig cfg = resolveConfig();
        String requestedChannel = request != null && request.getChannel() != null && !request.getChannel().isBlank()
                ? request.getChannel().trim().toUpperCase(Locale.ROOT)
                : "AUTO";

        String effectiveEmail = cfg.alertEmail();
        String effectivePhone = cfg.alertPhone();
        if (request != null && request.getRecipient() != null && !request.getRecipient().isBlank()) {
            String rec = request.getRecipient().trim();
            if (rec.contains("@")) {
                effectiveEmail = rec;
            } else {
                effectivePhone = rec;
            }
        }

        ResolvedConfig overridden = new ResolvedConfig(
                true,
                effectiveEmail,
                effectivePhone,
                "EMAIL".equals(requestedChannel) || "BOTH".equals(requestedChannel)
                        || ("AUTO".equals(requestedChannel) && cfg.emailEnabled()),
                "SMS".equals(requestedChannel) || "BOTH".equals(requestedChannel)
                        || ("AUTO".equals(requestedChannel) && cfg.smsEnabled()),
                cfg.emailWebhookUrl(),
                cfg.paymentFailureThreshold(),
                cfg.paymentFailureWindowMinutes(),
                cfg.cooldownMinutes(),
                cfg.updatedByName(),
                cfg.updatedAt()
        );

        String trackingId = "TEST-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        String title = "Alerte de test Mainteneur ReVibe FliP";
        String body = "[ReVibe FliP] Test du canal d'alerte mainteneur déclenché par "
                + (admin != null ? admin.getFullName() : "Mainteneur")
                + " (Suivi: " + trackingId + ").";

        AlertEventDto result = dispatchAlert(overridden, ALERT_TEST, SEVERITY_WARN, title, body, trackingId, requestedChannel);

        logMaintainerAudit(
                admin,
                "MAINTENANCE_ALERT_TEST",
                "SYSTEM",
                trackingId,
                "Envoi d'une alerte de test (" + result.getChannel() + ") — statut=" + result.getDeliveryStatus()
                        + ", destinataire=" + (result.getRecipient() != null ? result.getRecipient() : "-")
        );

        return result;
    }

    public void clearCooldownsAndCounters() {
        recentPaymentFailures.clear();
        lastAlertSentByKey.clear();
        inMemoryFallbackEvents.clear();
    }

    private AlertEventDto dispatchAlert(
            ResolvedConfig cfg,
            String alertType,
            String severity,
            String title,
            String body,
            String trackingId,
            String requestedChannel
    ) {
        List<String> usedChannels = new ArrayList<>();
        List<String> recipients = new ArrayList<>();
        List<String> details = new ArrayList<>();
        boolean anySent = false;

        boolean trySms = cfg.smsEnabled()
                && ("AUTO".equals(requestedChannel) || "SMS".equals(requestedChannel) || "BOTH".equals(requestedChannel));
        boolean tryEmail = cfg.emailEnabled()
                && ("AUTO".equals(requestedChannel) || "EMAIL".equals(requestedChannel) || "BOTH".equals(requestedChannel));

        if (trySms) {
            if (cfg.alertPhone() != null && !cfg.alertPhone().isBlank() && smsProvider.isConfigured()) {
                try {
                    smsProvider.sendSms(cfg.alertPhone(), truncate(body, 320));
                    usedChannels.add("SMS");
                    recipients.add(maskPhone(cfg.alertPhone()));
                    details.add("SMS envoyé à " + maskPhone(cfg.alertPhone()));
                    anySent = true;
                } catch (Exception ex) {
                    usedChannels.add("SMS");
                    recipients.add(maskPhone(cfg.alertPhone()));
                    details.add("Échec SMS: " + truncate(ex.getMessage(), 120));
                    log.error("Échec envoi SMS d'alerte mainteneur: {}", ex.getMessage());
                }
            } else {
                details.add("SMS non envoyé (numéro mainteneur ou passerelle SMS non configurée)");
            }
        }

        if (tryEmail) {
            if (cfg.alertEmail() != null && !cfg.alertEmail().isBlank()) {
                MaintainerEmailDispatcher.EmailDispatchResult emailRes = emailDispatcher.sendEmail(
                        cfg.alertEmail(),
                        title,
                        body,
                        cfg.emailWebhookUrl()
                );
                usedChannels.add("EMAIL");
                recipients.add(maskEmail(cfg.alertEmail()));
                details.add(emailRes.detail());
                if (emailRes.sent()) {
                    anySent = true;
                }
            } else {
                details.add("Email non envoyé (adresse email mainteneur absente)");
            }
        }

        // Toujours notifier les comptes ROLE_ADMIN dans l'application (fallback / doublon sûr)
        notifyAdminsInApp(title, body);

        String channelLabel = usedChannels.isEmpty() ? "IN_APP" : String.join("+", usedChannels);
        String recipientLabel = recipients.isEmpty() ? "Console Mainteneur" : String.join(", ", recipients);
        String deliveryStatus = anySent ? "SENT" : (usedChannels.isEmpty() ? "IN_APP_ONLY" : "FAILED");
        String deliveryDetail = truncate(String.join(" | ", details), 480);

        AlertEventDto fallbackDto = AlertEventDto.builder()
                .alertType(alertType)
                .severity(severity)
                .title(title)
                .message(body)
                .channel(channelLabel)
                .recipient(recipientLabel)
                .deliveryStatus(deliveryStatus)
                .deliveryDetail(deliveryDetail)
                .trackingId(trackingId)
                .createdAt(LocalDateTime.now())
                .build();

        try {
            MaintainerAlertEvent saved = eventRepository.save(MaintainerAlertEvent.builder()
                    .alertType(alertType)
                    .severity(severity)
                    .title(title)
                    .message(truncate(body, 980))
                    .channel(channelLabel)
                    .recipient(truncate(recipientLabel, 190))
                    .deliveryStatus(deliveryStatus)
                    .deliveryDetail(deliveryDetail)
                    .trackingId(trackingId)
                    .createdAt(fallbackDto.getCreatedAt())
                    .build());
            fallbackDto.setId(saved.getId());
        } catch (Exception ex) {
            log.warn("Impossible d'enregistrer MaintainerAlertEvent en DB (repli mémoire utilisé): {}", ex.getMessage());
        }

        inMemoryFallbackEvents.addFirst(fallbackDto);
        while (inMemoryFallbackEvents.size() > MAX_MEMORY_ALERTS) {
            inMemoryFallbackEvents.pollLast();
        }

        return fallbackDto;
    }

    private void notifyAdminsInApp(String title, String body) {
        try {
            List<User> admins = userRepository.findAll().stream()
                    .filter(u -> Role.ROLE_ADMIN.equals(u.getRole()) && !Boolean.TRUE.equals(u.getIsSuspended()))
                    .toList();
            for (User admin : admins) {
                notificationRepository.save(Notification.builder()
                        .user(admin)
                        .title(truncate(title, 145))
                        .message(body)
                        .type(NotificationType.SYSTEM)
                        .link("/admin")
                        .isRead(false)
                        .createdAt(LocalDateTime.now())
                        .build());
            }
        } catch (Exception ex) {
            log.warn("Notification in-app des administrateurs échouée: {}", ex.getMessage());
        }
    }

    private void logMaintainerAudit(User admin, String actionType, String targetType, String targetId, String details) {
        try {
            User actor = admin != null ? admin : userRepository.findFirstByRole(Role.ROLE_ADMIN).orElse(null);
            if (actor == null) {
                return;
            }
            adminActionLogRepository.save(AdminActionLog.builder()
                    .admin(actor)
                    .actionType(actionType)
                    .targetType(targetType)
                    .targetId(targetId)
                    .details(details)
                    .createdAt(LocalDateTime.now())
                    .build());
        } catch (Exception ex) {
            log.warn("Audit action alerte mainteneur non enregistré: {}", ex.getMessage());
        }
    }

    private boolean isInCooldown(String key, int cooldownMinutes, LocalDateTime now) {
        if (cooldownMinutes <= 0) {
            return false;
        }
        LocalDateTime last = lastAlertSentByKey.get(key);
        return last != null && last.plusMinutes(cooldownMinutes).isAfter(now);
    }

    private ResolvedConfig resolveConfig() {
        MaintainerAlertConfig saved = null;
        try {
            saved = configRepository.findFirstByOrderByIdAsc().orElse(null);
        } catch (Exception ignored) {
            // DB potentiellement indisponible lors d'une alerte DATABASE_DOWN
        }

        PlatformSetting platform = null;
        try {
            platform = platformSettingRepository.findFirstByOrderByIdAsc().orElse(null);
        } catch (Exception ignored) {
        }

        User fallbackAdmin = null;
        try {
            fallbackAdmin = userRepository.findFirstByRole(Role.ROLE_ADMIN).orElse(null);
        } catch (Exception ignored) {
        }

        boolean enabled = saved == null || !Boolean.FALSE.equals(saved.getEnabled());
        boolean emailEnabled = saved == null || !Boolean.FALSE.equals(saved.getEmailEnabled());
        boolean smsEnabled = saved == null || !Boolean.FALSE.equals(saved.getSmsEnabled());

        String email = firstNonBlank(
                saved != null ? saved.getAlertEmail() : null,
                defaultAlertEmail,
                platform != null ? platform.getSupportEmail() : null,
                fallbackAdmin != null ? fallbackAdmin.getEmail() : null
        );
        String phone = firstNonBlank(
                saved != null ? saved.getAlertPhone() : null,
                defaultAlertPhone,
                fallbackAdmin != null ? fallbackAdmin.getPhone() : null,
                platform != null ? platform.getSupportPhone() : null
        );

        String decryptedWebhook = null;
        if (saved != null && saved.getEmailWebhookUrlEnc() != null && !saved.getEmailWebhookUrlEnc().isBlank()) {
            try {
                decryptedWebhook = secretCryptoService.decrypt(saved.getEmailWebhookUrlEnc());
            } catch (Exception ex) {
                log.warn("Impossible de déchiffrer emailWebhookUrlEnc: {}", ex.getMessage());
            }
        }
        String webhookUrl = firstNonBlank(decryptedWebhook, defaultEmailWebhookUrl);

        int threshold = saved != null && saved.getPaymentFailureThreshold() != null && saved.getPaymentFailureThreshold() > 0
                ? saved.getPaymentFailureThreshold()
                : 3;
        int windowMin = saved != null && saved.getPaymentFailureWindowMinutes() != null && saved.getPaymentFailureWindowMinutes() > 0
                ? saved.getPaymentFailureWindowMinutes()
                : 15;
        int cooldownMin = saved != null && saved.getCooldownMinutes() != null && saved.getCooldownMinutes() >= 0
                ? saved.getCooldownMinutes()
                : 10;

        String updatedByName = null;
        if (saved != null && saved.getUpdatedBy() != null) {
            try {
                updatedByName = saved.getUpdatedBy().getFullName();
            } catch (Exception ignored) {
            }
        }

        return new ResolvedConfig(
                enabled,
                email,
                phone,
                emailEnabled,
                smsEnabled,
                webhookUrl,
                threshold,
                windowMin,
                cooldownMin,
                updatedByName,
                saved != null ? saved.getUpdatedAt() : null
        );
    }

    private AlertConfigDto toConfigDto(ResolvedConfig cfg) {
        return AlertConfigDto.builder()
                .enabled(cfg.enabled())
                .alertEmail(cfg.alertEmail())
                .alertPhone(cfg.alertPhone())
                .emailEnabled(cfg.emailEnabled())
                .smsEnabled(cfg.smsEnabled())
                .hasEmailWebhook(cfg.emailWebhookUrl() != null && !cfg.emailWebhookUrl().isBlank())
                .emailWebhookHost(extractHost(cfg.emailWebhookUrl()))
                .paymentFailureThreshold(cfg.paymentFailureThreshold())
                .paymentFailureWindowMinutes(cfg.paymentFailureWindowMinutes())
                .cooldownMinutes(cfg.cooldownMinutes())
                .updatedByName(cfg.updatedByName())
                .updatedAt(cfg.updatedAt())
                .build();
    }

    private AlertEventDto toEventDto(MaintainerAlertEvent e) {
        return AlertEventDto.builder()
                .id(e.getId())
                .alertType(e.getAlertType())
                .severity(e.getSeverity())
                .title(e.getTitle())
                .message(e.getMessage())
                .channel(e.getChannel())
                .recipient(e.getRecipient())
                .deliveryStatus(e.getDeliveryStatus())
                .deliveryDetail(e.getDeliveryDetail())
                .trackingId(e.getTrackingId())
                .createdAt(e.getCreatedAt())
                .build();
    }

    private String extractHost(String url) {
        if (url == null || url.isBlank()) {
            return null;
        }
        try {
            URI uri = URI.create(url.trim());
            return uri.getHost();
        } catch (Exception e) {
            return "webhook-configuré";
        }
    }

    private String normalizeTrackingId(String trackingId) {
        if (trackingId != null && !trackingId.isBlank()) {
            return truncate(trackingId.trim(), 75);
        }
        return "ALT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
    }

    private String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                return v.trim();
            }
        }
        return null;
    }

    private String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    private String truncate(String s, int max) {
        if (s == null) return "";
        String cleaned = s.replaceAll("[\\p{Cntrl}]", " ").trim();
        return cleaned.length() > max ? cleaned.substring(0, max) + "..." : cleaned;
    }

    private String maskPhone(String phone) {
        if (phone == null || phone.length() < 4) return "***";
        return phone.substring(0, Math.min(4, phone.length())) + "****" + phone.substring(phone.length() - 2);
    }

    private String maskEmail(String email) {
        if (email == null || !email.contains("@")) return "***";
        int idx = email.indexOf('@');
        if (idx <= 2) return "***" + email.substring(idx);
        return email.substring(0, 2) + "***" + email.substring(idx);
    }

    private record ResolvedConfig(
            boolean enabled,
            String alertEmail,
            String alertPhone,
            boolean emailEnabled,
            boolean smsEnabled,
            String emailWebhookUrl,
            int paymentFailureThreshold,
            int paymentFailureWindowMinutes,
            int cooldownMinutes,
            String updatedByName,
            LocalDateTime updatedAt
    ) {}
}
