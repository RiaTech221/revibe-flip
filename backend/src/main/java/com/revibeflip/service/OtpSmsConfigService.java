package com.revibeflip.service;

import com.revibeflip.dto.OtpSmsDtos.*;
import com.revibeflip.entity.SmsProviderConfig;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.SmsProviderType;
import com.revibeflip.repository.SmsProviderConfigRepository;
import com.revibeflip.security.SecretCryptoService;
import com.revibeflip.sms.SmsHttpTransport;
import com.revibeflip.sms.SmsProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Service de gestion dynamique du fournisseur OTP SMS (INTECH / TWILIO) :
 * chiffrement des identifiants, validation avant bascule, audit et test d'envoi.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class OtpSmsConfigService {

    private static final String DEFAULT_INTECH_API_URL = "https://gateway.intechsms.sn/api/send-sms";

    private final SmsProviderConfigRepository configRepository;
    private final SecretCryptoService secretCryptoService;
    private final SmsProperties smsProperties;
    private final SmsHttpTransport smsHttpTransport;
    private final AdminService adminService;
    private final SystemErrorTracker systemErrorTracker;

    private final SecureRandom secureRandom = new SecureRandom();
    private final AtomicReference<RuntimeSmsConfig> runtimeCache = new AtomicReference<>();

    public record RuntimeSmsConfig(
            SmsProviderType activeProvider,
            String intechApiUrl,
            String intechApiKey,
            String intechSenderId,
            String twilioAccountSid,
            String twilioAuthToken,
            String twilioFromNumber
    ) {
        public boolean isIntechConfigured() {
            return intechApiUrl != null && !intechApiUrl.isBlank()
                    && intechApiKey != null && !intechApiKey.isBlank();
        }

        public boolean isTwilioConfigured() {
            return twilioAccountSid != null && !twilioAccountSid.isBlank()
                    && twilioAuthToken != null && !twilioAuthToken.isBlank()
                    && twilioFromNumber != null && !twilioFromNumber.isBlank();
        }

        public boolean isActiveProviderConfigured() {
            return activeProvider == SmsProviderType.TWILIO ? isTwilioConfigured() : isIntechConfigured();
        }
    }

    public RuntimeSmsConfig getRuntimeConfig() {
        RuntimeSmsConfig cached = runtimeCache.get();
        if (cached != null) {
            return cached;
        }
        RuntimeSmsConfig loaded = loadRuntimeConfigFromDbOrEnv();
        runtimeCache.set(loaded);
        return loaded;
    }

    @Transactional(readOnly = true)
    public OtpSmsConfigDto getPublicConfig() {
        SmsProviderConfig entity = configRepository.findFirstByOrderByIdAsc().orElse(null);
        RuntimeSmsConfig runtime = getRuntimeConfig();

        return OtpSmsConfigDto.builder()
                .activeProvider(runtime.activeProvider())
                .intechApiUrl(runtime.intechApiUrl())
                .intechSenderId(runtime.intechSenderId())
                .hasIntechApiKey(runtime.intechApiKey() != null && !runtime.intechApiKey().isBlank())
                .intechConfigured(runtime.isIntechConfigured())
                .twilioFromNumber(runtime.twilioFromNumber())
                .hasTwilioAccountSid(runtime.twilioAccountSid() != null && !runtime.twilioAccountSid().isBlank())
                .hasTwilioAuthToken(runtime.twilioAuthToken() != null && !runtime.twilioAuthToken().isBlank())
                .twilioConfigured(runtime.isTwilioConfigured())
                .updatedByName(entity != null && entity.getUpdatedBy() != null ? entity.getUpdatedBy().getFullName() : null)
                .updatedAt(entity != null ? entity.getUpdatedAt() : null)
                .build();
    }

    @Transactional
    public OtpSmsConfigDto updateConfig(UpdateOtpSmsConfigRequest request, User admin) {
        SmsProviderConfig entity = configRepository.findFirstByOrderByIdAsc().orElseGet(() -> SmsProviderConfig.builder()
                .activeProvider(resolveDefaultProviderFromEnv())
                .intechApiUrl(resolveEnvIntechUrl())
                .intechSenderId(resolveEnvSenderId())
                .build());

        RuntimeSmsConfig currentRuntime = loadRuntimeConfigFromDbOrEnv();
        SmsProviderType previousProvider = currentRuntime.activeProvider();
        SmsProviderType targetProvider = request.getActiveProvider();

        // Résoudre les valeurs effectives (si champ secret vide, on conserve la valeur existante)
        String nextIntechUrl = firstNonBlank(request.getIntechApiUrl(), currentRuntime.intechApiUrl(), DEFAULT_INTECH_API_URL);
        String nextIntechKey = firstNonBlank(request.getIntechApiKey(), currentRuntime.intechApiKey(), null);
        String nextIntechSender = firstNonBlank(request.getIntechSenderId(), currentRuntime.intechSenderId(), "ReVibeFliP");

        String nextTwilioSid = firstNonBlank(request.getTwilioAccountSid(), currentRuntime.twilioAccountSid(), null);
        String nextTwilioToken = firstNonBlank(request.getTwilioAuthToken(), currentRuntime.twilioAuthToken(), null);
        String nextTwilioFrom = firstNonBlank(request.getTwilioFromNumber(), currentRuntime.twilioFromNumber(), null);

        // Critère : Refuser l'activation si le fournisseur choisi n'a pas ses identifiants
        if (targetProvider == SmsProviderType.INTECH) {
            if (isBlank(nextIntechUrl) || isBlank(nextIntechKey)) {
                throw new IllegalArgumentException(
                        "Impossible d'activer INTECH : les identifiants requis (URL API et clé app_key) ne sont pas configurés. Le fournisseur actuel ("
                                + previousProvider.name() + ") reste actif."
                );
            }
        } else if (targetProvider == SmsProviderType.TWILIO) {
            if (isBlank(nextTwilioSid) || isBlank(nextTwilioToken) || isBlank(nextTwilioFrom)) {
                throw new IllegalArgumentException(
                        "Impossible d'activer TWILIO : les identifiants requis (Account SID, Auth Token et numéro d'expédition) ne sont pas configurés. Le fournisseur actuel ("
                                + previousProvider.name() + ") reste actif."
                );
            }
        }

        entity.setActiveProvider(targetProvider);
        entity.setIntechApiUrl(nextIntechUrl);
        entity.setIntechSenderId(nextIntechSender);
        if (!isBlank(request.getIntechApiKey())) {
            entity.setIntechApiKeyEncrypted(secretCryptoService.encrypt(request.getIntechApiKey()));
        } else if (entity.getIntechApiKeyEncrypted() == null && !isBlank(nextIntechKey)) {
            entity.setIntechApiKeyEncrypted(secretCryptoService.encrypt(nextIntechKey));
        }

        if (!isBlank(request.getTwilioAccountSid())) {
            entity.setTwilioAccountSidEncrypted(secretCryptoService.encrypt(request.getTwilioAccountSid()));
        }
        if (!isBlank(request.getTwilioAuthToken())) {
            entity.setTwilioAuthTokenEncrypted(secretCryptoService.encrypt(request.getTwilioAuthToken()));
        }
        if (request.getTwilioFromNumber() != null) {
            entity.setTwilioFromNumber(request.getTwilioFromNumber().trim().isEmpty() ? null : request.getTwilioFromNumber().trim());
        }

        entity.setUpdatedBy(admin);
        entity.setUpdatedAt(LocalDateTime.now());
        SmsProviderConfig saved = configRepository.save(entity);

        RuntimeSmsConfig updatedRuntime = new RuntimeSmsConfig(
                saved.getActiveProvider(),
                nextIntechUrl,
                nextIntechKey,
                nextIntechSender,
                nextTwilioSid,
                nextTwilioToken,
                saved.getTwilioFromNumber()
        );
        runtimeCache.set(updatedRuntime);

        adminService.logAdminAction(
                admin,
                "MAINTENANCE_OTP_PROVIDER_UPDATE",
                "SMS_PROVIDER",
                saved.getActiveProvider().name(),
                "Configuration OTP SMS mise à jour : ancien fournisseur=" + previousProvider.name()
                        + ", nouveau fournisseur=" + saved.getActiveProvider().name()
        );

        return getPublicConfig();
    }

    public SendTestSmsResultDto sendTestSms(SendTestSmsRequest request, User admin) {
        RuntimeSmsConfig current = getRuntimeConfig();
        SmsProviderType chosen = request.getProvider() != null ? request.getProvider() : current.activeProvider();
        String cleanPhone = normalizePhone(request.getPhone());
        if (cleanPhone.isBlank()) {
            throw new IllegalArgumentException("Le numéro de téléphone de test est invalide.");
        }

        String masked = SmsHttpTransport.maskPhone(cleanPhone);
        String testCode = String.format("%06d", 100000 + secureRandom.nextInt(900000));
        String message = "Code de test ReVibe FliP : " + testCode + ". Fournisseur : " + chosen.name() + ".";

        boolean success = false;
        String resultMessage;

        try {
            if (chosen == SmsProviderType.INTECH) {
                String url = firstNonBlank(request.getIntechApiUrl(), current.intechApiUrl(), DEFAULT_INTECH_API_URL);
                String key = firstNonBlank(request.getIntechApiKey(), current.intechApiKey(), null);
                String sender = firstNonBlank(request.getIntechSenderId(), current.intechSenderId(), "ReVibeFliP");
                if (isBlank(url) || isBlank(key)) {
                    throw new IllegalArgumentException("Impossible d'envoyer le SMS de test : les identifiants INTECH (URL API et clé API) sont manquants.");
                }
                smsHttpTransport.sendIntech(null, url, key, sender, cleanPhone, message);
            } else {
                String sid = firstNonBlank(request.getTwilioAccountSid(), current.twilioAccountSid(), null);
                String token = firstNonBlank(request.getTwilioAuthToken(), current.twilioAuthToken(), null);
                String from = firstNonBlank(request.getTwilioFromNumber(), current.twilioFromNumber(), null);
                if (isBlank(sid) || isBlank(token) || isBlank(from)) {
                    throw new IllegalArgumentException("Impossible d'envoyer le SMS de test : les identifiants TWILIO (Account SID, Auth Token et numéro d'expédition) sont manquants.");
                }
                smsHttpTransport.sendTwilio(null, sid, token, from, cleanPhone, message);
            }
            success = true;
            resultMessage = "SMS de test envoyé avec succès à " + masked + " via " + chosen.name() + ".";
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            resultMessage = "Échec de l'envoi du SMS de test via " + chosen.name() + " : " + ex.getMessage();
            systemErrorTracker.recordError("OTP_TEST_SMS", chosen.name(), ex.getMessage(), masked);
        }

        adminService.logAdminAction(
                admin,
                "MAINTENANCE_OTP_TEST_SMS",
                "SMS_PROVIDER",
                chosen.name(),
                "Envoi SMS de test vers " + masked + " via " + chosen.name() + " : " + (success ? "SUCCÈS" : "ÉCHEC")
        );

        return SendTestSmsResultDto.builder()
                .success(success)
                .provider(chosen)
                .maskedPhone(masked)
                .message(resultMessage)
                .build();
    }

    public void evictCache() {
        runtimeCache.set(null);
    }

    private RuntimeSmsConfig loadRuntimeConfigFromDbOrEnv() {
        SmsProviderConfig db = configRepository.findFirstByOrderByIdAsc().orElse(null);

        SmsProviderType active = db != null && db.getActiveProvider() != null
                ? db.getActiveProvider()
                : resolveDefaultProviderFromEnv();

        String envUrl = resolveEnvIntechUrl();
        String envKey = !isBlank(smsProperties.getApiKey()) ? smsProperties.getApiKey().trim() : null;
        String envSender = resolveEnvSenderId();

        String intechUrl = db != null && !isBlank(db.getIntechApiUrl()) ? db.getIntechApiUrl().trim() : envUrl;
        String intechKey = db != null && !isBlank(db.getIntechApiKeyEncrypted())
                ? secretCryptoService.decrypt(db.getIntechApiKeyEncrypted())
                : envKey;
        String intechSender = db != null && !isBlank(db.getIntechSenderId()) ? db.getIntechSenderId().trim() : envSender;

        String envTwilioSid = !isBlank(smsProperties.getTwilioAccountSid()) ? smsProperties.getTwilioAccountSid().trim() : null;
        String envTwilioToken = !isBlank(smsProperties.getTwilioAuthToken()) ? smsProperties.getTwilioAuthToken().trim() : null;
        String envTwilioFrom = !isBlank(smsProperties.getTwilioFromNumber()) ? smsProperties.getTwilioFromNumber().trim() : null;

        String twilioSid = db != null && !isBlank(db.getTwilioAccountSidEncrypted())
                ? secretCryptoService.decrypt(db.getTwilioAccountSidEncrypted())
                : envTwilioSid;
        String twilioToken = db != null && !isBlank(db.getTwilioAuthTokenEncrypted())
                ? secretCryptoService.decrypt(db.getTwilioAuthTokenEncrypted())
                : envTwilioToken;
        String twilioFrom = db != null && !isBlank(db.getTwilioFromNumber())
                ? db.getTwilioFromNumber().trim()
                : envTwilioFrom;

        return new RuntimeSmsConfig(active, intechUrl, intechKey, intechSender, twilioSid, twilioToken, twilioFrom);
    }

    private SmsProviderType resolveDefaultProviderFromEnv() {
        String envProvider = smsProperties.getProvider() != null ? smsProperties.getProvider().trim().toLowerCase() : "";
        return envProvider.contains("twilio") ? SmsProviderType.TWILIO : SmsProviderType.INTECH;
    }

    private String resolveEnvIntechUrl() {
        return !isBlank(smsProperties.getApiUrl()) ? smsProperties.getApiUrl().trim() : DEFAULT_INTECH_API_URL;
    }

    private String resolveEnvSenderId() {
        return !isBlank(smsProperties.getSenderId()) ? smsProperties.getSenderId().trim() : "ReVibeFliP";
    }

    private String normalizePhone(String rawPhone) {
        if (rawPhone == null) return "";
        String cleaned = rawPhone.replaceAll("[\\s\\-\\(\\)\\.]", "");
        if (cleaned.matches("^7\\d{8}$")) {
            return "+221" + cleaned;
        }
        if (!cleaned.isBlank() && !cleaned.startsWith("+")) {
            return "+" + cleaned;
        }
        return cleaned;
    }

    private String firstNonBlank(String a, String b, String fallback) {
        if (!isBlank(a)) return a.trim();
        if (!isBlank(b)) return b.trim();
        return fallback;
    }

    private boolean isBlank(String val) {
        return val == null || val.isBlank();
    }
}
