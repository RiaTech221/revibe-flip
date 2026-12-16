package com.revibeflip.service;

import com.revibeflip.dto.PlatformStatusDto;
import com.revibeflip.dto.UpdatePlatformStatusRequest;
import com.revibeflip.entity.AdminActionLog;
import com.revibeflip.entity.PlatformSetting;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.PlatformFeature;
import com.revibeflip.repository.AdminActionLogRepository;
import com.revibeflip.repository.PlatformSettingRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Objects;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;

/**
 * Gère l'état du mode maintenance de la plateforme et des interrupteurs de fonctionnalités (US-46).
 * <p>
 * Maintient un cache mémoire de 10 secondes maximum, invalidé immédiatement à chaque mise à jour
 * pour permettre une activation/désactivation à chaud sans redéploiement. En cas d'erreur de lecture
 * en base, renvoie la dernière valeur connue (ou « tout disponible ») afin de ne pas bloquer la plateforme.
 * </p>
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class PlatformStatusService {

    public static final int MAX_MESSAGE_LENGTH = 500;
    public static final String DEFAULT_MAINTENANCE_MESSAGE =
            "La plateforme est temporairement en maintenance. Veuillez réessayer dans quelques instants.";
    private static final long CACHE_TTL_MS = 10_000L;
    private static final Pattern HTML_TAG_PATTERN = Pattern.compile("<[^>]*>");

    private final PlatformSettingRepository platformSettingRepository;
    private final AdminActionLogRepository adminActionLogRepository;

    private final AtomicReference<CachedStatus> cache = new AtomicReference<>();

    private record CachedStatus(PlatformStatusDto status, long expiresAtMs) {}

    public PlatformStatusDto getStatus() {
        long now = System.currentTimeMillis();
        CachedStatus current = cache.get();
        if (current != null && now < current.expiresAtMs()) {
            return current.status();
        }
        try {
            PlatformStatusDto fresh = platformSettingRepository.findFirstByOrderByIdAsc()
                    .map(PlatformStatusDto::fromEntity)
                    .orElseGet(PlatformStatusDto::allEnabled);
            cache.set(new CachedStatus(fresh, now + CACHE_TTL_MS));
            return fresh;
        } catch (Exception ex) {
            log.warn("Lecture de l'état de la plateforme impossible, utilisation du dernier état connu.");
            if (current != null) {
                return current.status();
            }
            return PlatformStatusDto.allEnabled();
        }
    }

    public boolean isMaintenanceMode() {
        return getStatus().isMaintenanceMode();
    }

    public boolean isFeatureEnabled(PlatformFeature feature) {
        PlatformStatusDto status = getStatus();
        return switch (feature) {
            case REGISTRATION -> status.isRegistrationEnabled();
            case PAYMENT -> status.isPaymentEnabled();
            case LISTING_PUBLICATION -> status.isListingPublicationEnabled();
            case MESSAGING -> status.isMessagingEnabled();
        };
    }

    public boolean isContactMaskingBotEnabled() {
        return getStatus().isContactMaskingBotEnabled();
    }

    public boolean isRegistrationOtpEnabled() {
        return getStatus().isRegistrationOtpEnabled();
    }

    public void evictCache() {
        cache.set(null);
    }

    /**
     * Met à jour partiellement le mode maintenance et/ou les 4 interrupteurs sans toucher
     * aux autres colonnes de {@link PlatformSetting}.
     */
    @Transactional
    public PlatformStatusDto updateStatus(UpdatePlatformStatusRequest request, User admin) {
        if (request == null) {
            throw new IllegalArgumentException("Requête de mise à jour invalide.");
        }

        if (request.getMaintenanceMessage() != null) {
            String trimmed = request.getMaintenanceMessage().trim();
            if (trimmed.length() > MAX_MESSAGE_LENGTH) {
                throw new IllegalArgumentException(
                        "Le message de maintenance ne peut pas dépasser " + MAX_MESSAGE_LENGTH + " caractères.");
            }
            if (HTML_TAG_PATTERN.matcher(trimmed).find() || trimmed.contains("<") || trimmed.contains(">")) {
                throw new IllegalArgumentException(
                        "Le message de maintenance ne doit pas contenir de balises HTML.");
            }
        }

        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc()
                .orElseGet(() -> platformSettingRepository.save(PlatformSetting.builder().build()));

        boolean oldMaintenance = Boolean.TRUE.equals(setting.getMaintenanceMode());
        boolean oldRegistration = !Boolean.FALSE.equals(setting.getRegistrationEnabled());
        boolean oldRegistrationOtp = !Boolean.FALSE.equals(setting.getRegistrationOtpEnabled());
        boolean oldPayment = !Boolean.FALSE.equals(setting.getPaymentEnabled());
        boolean oldPublication = !Boolean.FALSE.equals(setting.getListingPublicationEnabled());
        boolean oldMessaging = !Boolean.FALSE.equals(setting.getMessagingEnabled());
        boolean oldContactBot = !Boolean.FALSE.equals(setting.getContactMaskingBotEnabled());

        if (request.getMaintenanceMode() != null) {
            setting.setMaintenanceMode(request.getMaintenanceMode());
        }
        if (request.getMaintenanceMessage() != null) {
            String trimmed = request.getMaintenanceMessage().trim();
            setting.setMaintenanceMessage(trimmed.isEmpty() ? null : trimmed);
        }
        if (request.getRegistrationEnabled() != null) {
            setting.setRegistrationEnabled(request.getRegistrationEnabled());
        }
        if (request.getRegistrationOtpEnabled() != null) {
            setting.setRegistrationOtpEnabled(request.getRegistrationOtpEnabled());
        }
        if (request.getPaymentEnabled() != null) {
            setting.setPaymentEnabled(request.getPaymentEnabled());
        }
        if (request.getListingPublicationEnabled() != null) {
            setting.setListingPublicationEnabled(request.getListingPublicationEnabled());
        }
        if (request.getMessagingEnabled() != null) {
            setting.setMessagingEnabled(request.getMessagingEnabled());
        }
        if (request.getContactMaskingBotEnabled() != null) {
            setting.setContactMaskingBotEnabled(request.getContactMaskingBotEnabled());
        }

        // Message par défaut si la maintenance est activée sans texte
        if (Boolean.TRUE.equals(setting.getMaintenanceMode())
                && (setting.getMaintenanceMessage() == null || setting.getMaintenanceMessage().isBlank())) {
            setting.setMaintenanceMessage(DEFAULT_MAINTENANCE_MESSAGE);
        }

        setting.setUpdatedBy(admin);
        PlatformSetting saved = platformSettingRepository.save(setting);
        evictCache();

        PlatformStatusDto updated = PlatformStatusDto.fromEntity(saved);
        cache.set(new CachedStatus(updated, System.currentTimeMillis() + CACHE_TTL_MS));

        logToggleChange(admin, saved.getId(), "maintenance_mode", oldMaintenance, updated.isMaintenanceMode());
        logToggleChange(admin, saved.getId(), "registration_enabled", oldRegistration, updated.isRegistrationEnabled());
        logToggleChange(admin, saved.getId(), "registration_otp_enabled", oldRegistrationOtp, updated.isRegistrationOtpEnabled());
        logToggleChange(admin, saved.getId(), "payment_enabled", oldPayment, updated.isPaymentEnabled());
        logToggleChange(admin, saved.getId(), "listing_publication_enabled", oldPublication, updated.isListingPublicationEnabled());
        logToggleChange(admin, saved.getId(), "messaging_enabled", oldMessaging, updated.isMessagingEnabled());
        logToggleChange(admin, saved.getId(), "contact_masking_bot_enabled", oldContactBot, updated.isContactMaskingBotEnabled());

        return updated;
    }

    private void logToggleChange(User admin, Long settingId, String toggleName, boolean oldVal, boolean newVal) {
        if (Objects.equals(oldVal, newVal)) {
            return;
        }
        // Ne journalise jamais le texte du message de maintenance
        adminActionLogRepository.save(AdminActionLog.builder()
                .admin(admin)
                .actionType("PLATFORM_STATUS_UPDATE")
                .targetType("PLATFORM_SETTING")
                .targetId(String.valueOf(settingId))
                .details(toggleName + ": " + oldVal + " -> " + newVal)
                .build());
    }
}
