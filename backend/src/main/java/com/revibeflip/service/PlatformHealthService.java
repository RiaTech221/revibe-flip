package com.revibeflip.service;

import com.revibeflip.dto.MaintenanceDtos.SystemErrorDto;
import com.revibeflip.dto.PlatformHealthDtos.*;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.PaymentStatus;
import com.revibeflip.entity.enums.SmsProviderType;
import com.revibeflip.payment.PayTechProperties;
import com.revibeflip.repository.PaymentRepository;
import com.revibeflip.sms.SmsProperties;
import com.revibeflip.sms.SmsProvider;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.info.BuildProperties;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.broker.SimpleBrokerMessageHandler;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.socket.config.WebSocketMessageBrokerStats;

import javax.sql.DataSource;
import java.lang.management.ManagementFactory;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Service de diagnostic et de test en temps réel de la santé de chaque brique
 * de la plateforme (API, Base de données, SMS, PayTech, Cloudinary, WebSocket)
 * ainsi que des métadonnées de version et de déploiement (US-45).
 */
@Service
@Slf4j
public class PlatformHealthService {

    private static final int PROBE_CONNECT_TIMEOUT_MS = 3000;
    private static final int PROBE_READ_TIMEOUT_MS = 5000;
    private static final long DB_SLOW_THRESHOLD_MS = 500L;
    private static final long RECENT_ERROR_WINDOW_MINUTES = 15L;

    private final JdbcTemplate jdbcTemplate;
    private final DataSource dataSource;
    private final Environment environment;
    private final PlatformStatusService platformStatusService;
    private final SystemErrorTracker systemErrorTracker;
    private final OtpSmsConfigService otpSmsConfigService;
    private final SmsProperties smsProperties;
    private final SmsProvider smsProvider;
    private final PayTechProperties payTechProperties;
    private final PaymentRepository paymentRepository;
    private final AdminService adminService;
    private final ObjectProvider<SimpMessagingTemplate> messagingTemplateProvider;
    private final ObjectProvider<SimpleBrokerMessageHandler> brokerMessageHandlerProvider;
    private final ObjectProvider<WebSocketMessageBrokerStats> webSocketStatsProvider;
    private final ObjectProvider<BuildProperties> buildPropertiesProvider;

    @Value("${revibeflip.storage.provider:local}")
    private String storageProvider;

    @Value("${revibeflip.storage.cloudinary.cloud-name:}")
    private String cloudinaryCloudName;

    @Value("${revibeflip.storage.cloudinary.api-key:}")
    private String cloudinaryApiKey;

    @Value("${revibeflip.storage.cloudinary.api-secret:}")
    private String cloudinaryApiSecret;

    @Value("${revibeflip.app.version:}")
    private String configuredAppVersion;

    @Value("${revibeflip.app.deployed-at:}")
    private String configuredDeployedAt;

    private volatile RestTemplate restTemplate;
    private final Map<PlatformServiceKey, ServiceHealthDto> lastTestResults = new ConcurrentHashMap<>();

    public PlatformHealthService(
            JdbcTemplate jdbcTemplate,
            DataSource dataSource,
            Environment environment,
            PlatformStatusService platformStatusService,
            SystemErrorTracker systemErrorTracker,
            OtpSmsConfigService otpSmsConfigService,
            SmsProperties smsProperties,
            SmsProvider smsProvider,
            PayTechProperties payTechProperties,
            PaymentRepository paymentRepository,
            AdminService adminService,
            ObjectProvider<SimpMessagingTemplate> messagingTemplateProvider,
            ObjectProvider<SimpleBrokerMessageHandler> brokerMessageHandlerProvider,
            ObjectProvider<WebSocketMessageBrokerStats> webSocketStatsProvider,
            ObjectProvider<BuildProperties> buildPropertiesProvider
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.dataSource = dataSource;
        this.environment = environment;
        this.platformStatusService = platformStatusService;
        this.systemErrorTracker = systemErrorTracker;
        this.otpSmsConfigService = otpSmsConfigService;
        this.smsProperties = smsProperties;
        this.smsProvider = smsProvider;
        this.payTechProperties = payTechProperties;
        this.paymentRepository = paymentRepository;
        this.adminService = adminService;
        this.messagingTemplateProvider = messagingTemplateProvider;
        this.brokerMessageHandlerProvider = brokerMessageHandlerProvider;
        this.webSocketStatsProvider = webSocketStatsProvider;
        this.buildPropertiesProvider = buildPropertiesProvider;
        this.restTemplate = buildRestTemplate();
    }

    public RestTemplate getRestTemplate() {
        return restTemplate;
    }

    public void resetRestTemplate() {
        this.restTemplate = buildRestTemplate();
        this.lastTestResults.clear();
    }

    public PlatformHealthDashboardDto getHealthDashboard() {
        List<ServiceHealthDto> services = List.of(
                checkService(PlatformServiceKey.API, false),
                checkService(PlatformServiceKey.DATABASE, false),
                checkService(PlatformServiceKey.SMS, false),
                checkService(PlatformServiceKey.PAYTECH, false),
                checkService(PlatformServiceKey.CLOUDINARY, false),
                checkService(PlatformServiceKey.WEBSOCKET, false)
        );
        return buildDashboardDto(services);
    }

    public ServiceHealthDto getServiceHealth(String rawServiceKey) {
        PlatformServiceKey key = parseServiceKey(rawServiceKey);
        return checkService(key, false);
    }

    public ServiceHealthDto testService(String rawServiceKey, User admin) {
        PlatformServiceKey key = parseServiceKey(rawServiceKey);
        ServiceHealthDto result = checkService(key, true);
        lastTestResults.put(key, result);

        if (admin != null) {
            adminService.logAdminAction(
                    admin,
                    "MAINTENANCE_HEALTH_TEST",
                    "SYSTEM",
                    key.name(),
                    "Test de santé du service " + result.getLabel() + " : " + result.getStatus().name()
                            + (result.getLatencyMs() != null ? " (" + result.getLatencyMs() + " ms)" : "")
                            + " — " + result.getSummary()
            );
        }
        return result;
    }

    public PlatformHealthDashboardDto testAllServices(User admin) {
        List<ServiceHealthDto> results = new ArrayList<>();
        for (PlatformServiceKey key : PlatformServiceKey.values()) {
            ServiceHealthDto result = checkService(key, true);
            lastTestResults.put(key, result);
            results.add(result);
        }
        PlatformHealthDashboardDto dashboard = buildDashboardDto(results);

        if (admin != null) {
            adminService.logAdminAction(
                    admin,
                    "MAINTENANCE_HEALTH_TEST_ALL",
                    "SYSTEM",
                    "ALL_SERVICES",
                    "Test complet de santé plateforme exécuté : état global " + dashboard.getOverallStatus().name()
            );
        }
        return dashboard;
    }

    public PlatformServiceKey parseServiceKey(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) {
            throw new IllegalArgumentException("Identifiant de service requis (API, DATABASE, SMS, PAYTECH, CLOUDINARY, WEBSOCKET).");
        }
        String normalized = rawKey.trim().toUpperCase(Locale.ROOT);
        try {
            return PlatformServiceKey.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(
                    "Service inconnu : " + rawKey + ". Valeurs autorisées : API, DATABASE, SMS, PAYTECH, CLOUDINARY, WEBSOCKET."
            );
        }
    }

    private PlatformHealthDashboardDto buildDashboardDto(List<ServiceHealthDto> services) {
        ServiceHealthStatus overall = ServiceHealthStatus.GREEN;
        for (ServiceHealthDto s : services) {
            if (s.getStatus() == ServiceHealthStatus.RED) {
                overall = ServiceHealthStatus.RED;
                break;
            }
            if (s.getStatus() == ServiceHealthStatus.ORANGE) {
                overall = ServiceHealthStatus.ORANGE;
            }
        }

        long startMillis = ManagementFactory.getRuntimeMXBean().getStartTime();
        LocalDateTime serverStartedAt = LocalDateTime.ofInstant(Instant.ofEpochMilli(startMillis), ZoneId.systemDefault());
        long uptimeSeconds = Math.max(0L, (System.currentTimeMillis() - startMillis) / 1000L);

        return PlatformHealthDashboardDto.builder()
                .overallStatus(overall)
                .overallLabel(statusToLabel(overall))
                .deployedVersion(resolveDeployedVersion())
                .lastDeployedAt(resolveLastDeployedAt(serverStartedAt))
                .serverStartedAt(serverStartedAt)
                .uptimeSeconds(uptimeSeconds)
                .environment(resolveActiveEnvironment())
                .commitSha(resolveShortCommitSha())
                .checkedAt(LocalDateTime.now())
                .services(services)
                .build();
    }

    private ServiceHealthDto checkService(PlatformServiceKey key, boolean activeTest) {
        return switch (key) {
            case API -> checkApi(activeTest);
            case DATABASE -> checkDatabase(activeTest);
            case SMS -> checkSms(activeTest);
            case PAYTECH -> checkPayTech(activeTest);
            case CLOUDINARY -> checkCloudinary(activeTest);
            case WEBSOCKET -> checkWebSocket(activeTest);
        };
    }

    private ServiceHealthDto checkApi(boolean activeTest) {
        long startNs = System.nanoTime();
        LocalDateTime now = LocalDateTime.now();
        ServiceHealthDto previousTest = lastTestResults.get(PlatformServiceKey.API);

        boolean maintenanceMode = platformStatusService.isMaintenanceMode();
        List<SystemErrorDto> recentErrors = getRecentErrorsSince(now.minusMinutes(RECENT_ERROR_WINDOW_MINUTES));
        long criticalCount = recentErrors.stream()
                .filter(e -> SystemErrorTracker.LEVEL_CRITICAL.equalsIgnoreCase(e.getLevel()))
                .count();

        Runtime runtime = Runtime.getRuntime();
        long maxMb = Math.max(1L, runtime.maxMemory() / (1024 * 1024));
        long usedMb = (runtime.totalMemory() - runtime.freeMemory()) / (1024 * 1024);
        long heapPct = (usedMb * 100L) / maxMb;

        ServiceHealthStatus status = ServiceHealthStatus.GREEN;
        String summary = "API Spring Boot opérationnelle";
        if (maintenanceMode) {
            status = ServiceHealthStatus.ORANGE;
            summary = "API active en mode maintenance";
        } else if (criticalCount > 0 || heapPct >= 90) {
            status = ServiceHealthStatus.ORANGE;
            summary = criticalCount > 0
                    ? criticalCount + " erreur(s) critique(s) récente(s) détectée(s)"
                    : "Mémoire JVM élevée (" + heapPct + "%)";
        }

        long latencyMs = elapsedMs(startNs);
        String detail = String.format(
                "Profil %s • Java %s • Mémoire JVM %d/%d Mo (%d%%) • %d erreur(s) sur 15 min",
                resolveActiveEnvironment(),
                System.getProperty("java.version", "21"),
                usedMb,
                maxMb,
                heapPct,
                recentErrors.size()
        );

        return ServiceHealthDto.builder()
                .serviceKey(PlatformServiceKey.API)
                .label("API Backend")
                .description("Serveur applicatif Spring Boot, sécurité JWT et endpoints REST.")
                .status(status)
                .statusLabel(statusToLabel(status))
                .configured(true)
                .latencyMs(latencyMs)
                .summary(summary)
                .detail(detail)
                .lastCheckedAt(now)
                .lastTestedAt(activeTest ? now : (previousTest != null ? previousTest.getLastTestedAt() : null))
                .testSupported(true)
                .build();
    }

    private ServiceHealthDto checkDatabase(boolean activeTest) {
        long startNs = System.nanoTime();
        LocalDateTime now = LocalDateTime.now();
        ServiceHealthDto previousTest = lastTestResults.get(PlatformServiceKey.DATABASE);

        try {
            Integer ping = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            long latencyMs = elapsedMs(startNs);
            if (ping == null || ping != 1) {
                return buildDbFailure("La requête SELECT 1 n'a retourné aucun résultat.", latencyMs, now, activeTest, previousTest);
            }

            String dbProduct = resolveDatabaseProduct();
            ServiceHealthStatus status = latencyMs >= DB_SLOW_THRESHOLD_MS
                    ? ServiceHealthStatus.ORANGE
                    : ServiceHealthStatus.GREEN;
            String summary = status == ServiceHealthStatus.ORANGE
                    ? "Base de données lente (" + latencyMs + " ms)"
                    : "Connexion SQL active (" + latencyMs + " ms)";

            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.DATABASE)
                    .label("Base de données")
                    .description("Disponibilité et temps de réponse du pool SQL (SELECT 1).")
                    .status(status)
                    .statusLabel(statusToLabel(status))
                    .configured(true)
                    .latencyMs(latencyMs)
                    .summary(summary)
                    .detail("Moteur : " + dbProduct + " • Sonde SQL SELECT 1 validée")
                    .lastCheckedAt(now)
                    .lastTestedAt(activeTest ? now : (previousTest != null ? previousTest.getLastTestedAt() : null))
                    .testSupported(true)
                    .build();
        } catch (Exception ex) {
            long latencyMs = elapsedMs(startNs);
            return buildDbFailure(truncate(ex.getMessage(), 180), latencyMs, now, activeTest, previousTest);
        }
    }

    private ServiceHealthDto buildDbFailure(
            String reason,
            long latencyMs,
            LocalDateTime now,
            boolean activeTest,
            ServiceHealthDto previousTest
    ) {
        return ServiceHealthDto.builder()
                .serviceKey(PlatformServiceKey.DATABASE)
                .label("Base de données")
                .description("Disponibilité et temps de réponse du pool SQL (SELECT 1).")
                .status(ServiceHealthStatus.RED)
                .statusLabel(statusToLabel(ServiceHealthStatus.RED))
                .configured(true)
                .latencyMs(latencyMs)
                .summary("Base de données inaccessible")
                .detail("Erreur SQL : " + (reason != null && !reason.isBlank() ? reason : "Connexion refusée"))
                .lastCheckedAt(now)
                .lastTestedAt(activeTest ? now : (previousTest != null ? previousTest.getLastTestedAt() : null))
                .testSupported(true)
                .build();
    }

    private ServiceHealthDto checkSms(boolean activeTest) {
        LocalDateTime now = LocalDateTime.now();
        ServiceHealthDto previousTest = lastTestResults.get(PlatformServiceKey.SMS);
        OtpSmsConfigService.RuntimeSmsConfig cfg = otpSmsConfigService.getRuntimeConfig();
        boolean configured = cfg.isActiveProviderConfigured() || smsProvider.isConfigured();
        SmsProviderType provider = cfg.activeProvider();

        if (!configured) {
            ServiceHealthStatus status = (activeTest || isProdProfile())
                    ? ServiceHealthStatus.RED
                    : ServiceHealthStatus.ORANGE;
            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.SMS)
                    .label("Service SMS (OTP)")
                    .description("Passerelle d'envoi des codes OTP et alertes SMS (INTECH / TWILIO).")
                    .status(status)
                    .statusLabel(statusToLabel(status))
                    .configured(false)
                    .latencyMs(activeTest ? 0L : null)
                    .summary(activeTest
                            ? "Échec du test : identifiants SMS manquants"
                            : "Fournisseur SMS non configuré (" + provider.name() + ")")
                    .detail("Activez et renseignez INTECH ou TWILIO dans la configuration OTP SMS.")
                    .lastCheckedAt(now)
                    .lastTestedAt(activeTest ? now : (previousTest != null ? previousTest.getLastTestedAt() : null))
                    .testSupported(true)
                    .build();
        }

        if (!activeTest) {
            long smsErrors = countRecentErrorsByCategories(now, Set.of("SMS", "OTP", "OTP_SMS", "SMS_CONFIG"));
            ServiceHealthStatus passiveStatus = smsErrors > 0 ? ServiceHealthStatus.ORANGE : ServiceHealthStatus.GREEN;
            String summary = smsErrors > 0
                    ? "Fournisseur " + provider.name() + " actif avec erreur(s) récente(s)"
                    : "Fournisseur " + provider.name() + " configuré et prêt";

            if (previousTest != null && previousTest.getStatus() == ServiceHealthStatus.RED) {
                passiveStatus = ServiceHealthStatus.RED;
                summary = previousTest.getSummary();
            }

            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.SMS)
                    .label("Service SMS (OTP)")
                    .description("Passerelle d'envoi des codes OTP et alertes SMS (INTECH / TWILIO).")
                    .status(passiveStatus)
                    .statusLabel(statusToLabel(passiveStatus))
                    .configured(true)
                    .latencyMs(previousTest != null ? previousTest.getLatencyMs() : null)
                    .summary(summary)
                    .detail(describeSmsTarget(cfg))
                    .lastCheckedAt(now)
                    .lastTestedAt(previousTest != null ? previousTest.getLastTestedAt() : null)
                    .testSupported(true)
                    .build();
        }

        // Test actif sans envoi de SMS payant
        long startNs = System.nanoTime();
        if (provider == SmsProviderType.TWILIO && cfg.isTwilioConfigured()) {
            String url = "https://api.twilio.com/2010-04-01/Accounts/" + cfg.twilioAccountSid().trim() + ".json";
            HttpHeaders headers = new HttpHeaders();
            headers.setBasicAuth(cfg.twilioAccountSid().trim(), cfg.twilioAuthToken().trim(), StandardCharsets.UTF_8);
            return executeExternalHttpProbe(
                    PlatformServiceKey.SMS,
                    "Service SMS (OTP)",
                    "Passerelle d'envoi des codes OTP et alertes SMS (INTECH / TWILIO).",
                    url,
                    HttpMethod.GET,
                    headers,
                    false,
                    "API Twilio joignable et authentifiée",
                    "Hôte : api.twilio.com • Fournisseur TWILIO",
                    startNs,
                    now
            );
        }

        String intechUrl = cfg.isIntechConfigured() ? cfg.intechApiUrl() : smsProperties.getApiUrl();
        if (intechUrl == null || intechUrl.isBlank()) {
            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.SMS)
                    .label("Service SMS (OTP)")
                    .description("Passerelle d'envoi des codes OTP et alertes SMS (INTECH / TWILIO).")
                    .status(ServiceHealthStatus.GREEN)
                    .statusLabel(statusToLabel(ServiceHealthStatus.GREEN))
                    .configured(true)
                    .latencyMs(elapsedMs(startNs))
                    .summary("Fournisseur SMS opérationnel")
                    .detail(describeSmsTarget(cfg))
                    .lastCheckedAt(now)
                    .lastTestedAt(now)
                    .testSupported(true)
                    .build();
        }

        return executeExternalHttpProbe(
                PlatformServiceKey.SMS,
                "Service SMS (OTP)",
                "Passerelle d'envoi des codes OTP et alertes SMS (INTECH / TWILIO).",
                intechUrl.trim(),
                HttpMethod.GET,
                new HttpHeaders(),
                true,
                "Passerelle " + provider.name() + " joignable",
                describeSmsTarget(cfg),
                startNs,
                now
        );
    }

    private ServiceHealthDto checkPayTech(boolean activeTest) {
        LocalDateTime now = LocalDateTime.now();
        ServiceHealthDto previousTest = lastTestResults.get(PlatformServiceKey.PAYTECH);
        boolean configured = payTechProperties.isConfigured();

        if (!configured) {
            ServiceHealthStatus status = (activeTest || isProdProfile())
                    ? ServiceHealthStatus.RED
                    : ServiceHealthStatus.ORANGE;
            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.PAYTECH)
                    .label("PayTech")
                    .description("Agrégateur de paiement Mobile Money (Wave, Orange Money, Free) et virements.")
                    .status(status)
                    .statusLabel(statusToLabel(status))
                    .configured(false)
                    .latencyMs(activeTest ? 0L : null)
                    .summary(activeTest
                            ? "Échec du test : identifiants PayTech manquants"
                            : "PayTech non configuré (variables d'environnement absentes)")
                    .detail("Hôte cible : " + extractHost(payTechProperties.getBaseUrl()) + " • Env : " + payTechProperties.getEnv())
                    .lastCheckedAt(now)
                    .lastTestedAt(activeTest ? now : (previousTest != null ? previousTest.getLastTestedAt() : null))
                    .testSupported(true)
                    .build();
        }

        if (!activeTest) {
            long paymentErrors = countRecentErrorsByCategories(now, Set.of("PAYMENT_GATEWAY", "PAYMENT_PAYOUT_RETRY", "PAYMENT_ALERT"));
            long stalePending = paymentRepository.findByStatusAndCreatedAtBefore(
                    PaymentStatus.INITIATED,
                    now.minusMinutes(15)
            ).size();

            ServiceHealthStatus passiveStatus = (paymentErrors > 0 || stalePending >= 5)
                    ? ServiceHealthStatus.ORANGE
                    : ServiceHealthStatus.GREEN;
            String summary = paymentErrors > 0
                    ? paymentErrors + " alerte(s) paiement récente(s) détectée(s)"
                    : "Passerelle PayTech configurée (" + payTechProperties.getEnv() + ")";

            if (previousTest != null && previousTest.getStatus() == ServiceHealthStatus.RED) {
                passiveStatus = ServiceHealthStatus.RED;
                summary = previousTest.getSummary();
            }

            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.PAYTECH)
                    .label("PayTech")
                    .description("Agrégateur de paiement Mobile Money (Wave, Orange Money, Free) et virements.")
                    .status(passiveStatus)
                    .statusLabel(statusToLabel(passiveStatus))
                    .configured(true)
                    .latencyMs(previousTest != null ? previousTest.getLatencyMs() : null)
                    .summary(summary)
                    .detail("Hôte : " + extractHost(payTechProperties.getBaseUrl())
                            + " • Env : " + payTechProperties.getEnv()
                            + " • Paiements en attente (>15 min) : " + stalePending)
                    .lastCheckedAt(now)
                    .lastTestedAt(previousTest != null ? previousTest.getLastTestedAt() : null)
                    .testSupported(true)
                    .build();
        }

        long startNs = System.nanoTime();
        String baseUrl = payTechProperties.getBaseUrl() != null ? payTechProperties.getBaseUrl().trim() : "https://paytech.sn/api";
        if (baseUrl.endsWith("/")) {
            baseUrl = baseUrl.substring(0, baseUrl.length() - 1);
        }
        String probeUrl = baseUrl + "/payment/get-status?token_payment=healthcheck-probe";

        HttpHeaders headers = new HttpHeaders();
        headers.set("API_KEY", payTechProperties.getApiKey().trim());
        headers.set("API_SECRET", payTechProperties.getApiSecret().trim());

        return executeExternalHttpProbe(
                PlatformServiceKey.PAYTECH,
                "PayTech",
                "Agrégateur de paiement Mobile Money (Wave, Orange Money, Free) et virements.",
                probeUrl,
                HttpMethod.GET,
                headers,
                false,
                "API PayTech joignable et clés acceptées",
                "Hôte : " + extractHost(baseUrl) + " • Env : " + payTechProperties.getEnv(),
                startNs,
                now
        );
    }

    private ServiceHealthDto checkCloudinary(boolean activeTest) {
        LocalDateTime now = LocalDateTime.now();
        ServiceHealthDto previousTest = lastTestResults.get(PlatformServiceKey.CLOUDINARY);
        boolean isCloudinaryProvider = "cloudinary".equalsIgnoreCase(storageProvider != null ? storageProvider.trim() : "");
        boolean hasCredentials = isNotBlank(cloudinaryCloudName) && isNotBlank(cloudinaryApiKey) && isNotBlank(cloudinaryApiSecret);

        if (!isCloudinaryProvider) {
            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.CLOUDINARY)
                    .label("Cloudinary")
                    .description("Stockage cloud et optimisation des photos d'annonces et avatars.")
                    .status(ServiceHealthStatus.ORANGE)
                    .statusLabel(statusToLabel(ServiceHealthStatus.ORANGE))
                    .configured(false)
                    .latencyMs(activeTest ? 0L : null)
                    .summary("Stockage local actif (Cloudinary désactivé)")
                    .detail("STORAGE_PROVIDER=" + (isNotBlank(storageProvider) ? storageProvider.trim() : "local")
                            + " — passez à cloudinary en production.")
                    .lastCheckedAt(now)
                    .lastTestedAt(activeTest ? now : (previousTest != null ? previousTest.getLastTestedAt() : null))
                    .testSupported(true)
                    .build();
        }

        if (!hasCredentials) {
            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.CLOUDINARY)
                    .label("Cloudinary")
                    .description("Stockage cloud et optimisation des photos d'annonces et avatars.")
                    .status(ServiceHealthStatus.RED)
                    .statusLabel(statusToLabel(ServiceHealthStatus.RED))
                    .configured(false)
                    .latencyMs(activeTest ? 0L : null)
                    .summary("Cloudinary activé mais identifiants incomplets")
                    .detail("Vérifiez CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY et CLOUDINARY_API_SECRET.")
                    .lastCheckedAt(now)
                    .lastTestedAt(activeTest ? now : (previousTest != null ? previousTest.getLastTestedAt() : null))
                    .testSupported(true)
                    .build();
        }

        if (!activeTest) {
            long uploadErrors = countRecentErrorsByCategories(now, Set.of("STORAGE", "CLOUDINARY", "UPLOAD"));
            ServiceHealthStatus passiveStatus = uploadErrors > 0 ? ServiceHealthStatus.ORANGE : ServiceHealthStatus.GREEN;
            String summary = uploadErrors > 0
                    ? uploadErrors + " erreur(s) de stockage récente(s)"
                    : "Cloudinary configuré (" + cloudinaryCloudName.trim() + ")";

            if (previousTest != null && previousTest.getStatus() == ServiceHealthStatus.RED) {
                passiveStatus = ServiceHealthStatus.RED;
                summary = previousTest.getSummary();
            }

            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.CLOUDINARY)
                    .label("Cloudinary")
                    .description("Stockage cloud et optimisation des photos d'annonces et avatars.")
                    .status(passiveStatus)
                    .statusLabel(statusToLabel(passiveStatus))
                    .configured(true)
                    .latencyMs(previousTest != null ? previousTest.getLatencyMs() : null)
                    .summary(summary)
                    .detail("Cloud : " + cloudinaryCloudName.trim() + " • Hôte : api.cloudinary.com")
                    .lastCheckedAt(now)
                    .lastTestedAt(previousTest != null ? previousTest.getLastTestedAt() : null)
                    .testSupported(true)
                    .build();
        }

        long startNs = System.nanoTime();
        String pingUrl = "https://api.cloudinary.com/v1_1/" + cloudinaryCloudName.trim() + "/ping";
        HttpHeaders headers = new HttpHeaders();
        headers.setBasicAuth(cloudinaryApiKey.trim(), cloudinaryApiSecret.trim(), StandardCharsets.UTF_8);

        return executeExternalHttpProbe(
                PlatformServiceKey.CLOUDINARY,
                "Cloudinary",
                "Stockage cloud et optimisation des photos d'annonces et avatars.",
                pingUrl,
                HttpMethod.GET,
                headers,
                false,
                "API Cloudinary joignable et authentifiée",
                "Cloud : " + cloudinaryCloudName.trim() + " • Hôte : api.cloudinary.com",
                startNs,
                now
        );
    }

    private ServiceHealthDto checkWebSocket(boolean activeTest) {
        long startNs = System.nanoTime();
        LocalDateTime now = LocalDateTime.now();
        ServiceHealthDto previousTest = lastTestResults.get(PlatformServiceKey.WEBSOCKET);

        SimpMessagingTemplate messagingTemplate = messagingTemplateProvider.getIfAvailable();
        SimpleBrokerMessageHandler brokerHandler = brokerMessageHandlerProvider.getIfAvailable();
        WebSocketMessageBrokerStats wsStats = webSocketStatsProvider.getIfAvailable();

        if (messagingTemplate == null) {
            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.WEBSOCKET)
                    .label("Temps réel (WebSocket)")
                    .description("Broker STOMP (/ws) pour la messagerie instantanée et les notifications.")
                    .status(ServiceHealthStatus.RED)
                    .statusLabel(statusToLabel(ServiceHealthStatus.RED))
                    .configured(false)
                    .latencyMs(elapsedMs(startNs))
                    .summary("Broker WebSocket non initialisé")
                    .detail("SimpMessagingTemplate absent du contexte applicatif.")
                    .lastCheckedAt(now)
                    .lastTestedAt(activeTest ? now : (previousTest != null ? previousTest.getLastTestedAt() : null))
                    .testSupported(true)
                    .build();
        }

        boolean brokerRunning = brokerHandler == null || brokerHandler.isRunning();
        if (!brokerRunning) {
            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.WEBSOCKET)
                    .label("Temps réel (WebSocket)")
                    .description("Broker STOMP (/ws) pour la messagerie instantanée et les notifications.")
                    .status(ServiceHealthStatus.RED)
                    .statusLabel(statusToLabel(ServiceHealthStatus.RED))
                    .configured(true)
                    .latencyMs(elapsedMs(startNs))
                    .summary("Broker STOMP arrêté")
                    .detail("SimpleBrokerMessageHandler n'est pas en cours d'exécution.")
                    .lastCheckedAt(now)
                    .lastTestedAt(activeTest ? now : (previousTest != null ? previousTest.getLastTestedAt() : null))
                    .testSupported(true)
                    .build();
        }

        try {
            if (activeTest) {
                messagingTemplate.convertAndSend(
                        "/topic/maintenance/health-ping",
                        Map.of("type", "HEALTH_PING", "timestamp", now.toString())
                );
            }
            long latencyMs = elapsedMs(startNs);
            String sessionStats = wsStats != null ? "Broker STOMP actif" : "Broker STOMP prêt";

            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.WEBSOCKET)
                    .label("Temps réel (WebSocket)")
                    .description("Broker STOMP (/ws) pour la messagerie instantanée et les notifications.")
                    .status(ServiceHealthStatus.GREEN)
                    .statusLabel(statusToLabel(ServiceHealthStatus.GREEN))
                    .configured(true)
                    .latencyMs(latencyMs)
                    .summary(activeTest
                            ? "Signal STOMP transmis avec succès (" + latencyMs + " ms)"
                            : "Broker STOMP opérationnel (/ws)")
                    .detail("Canaux : /topic, /queue • " + truncate(sessionStats, 120))
                    .lastCheckedAt(now)
                    .lastTestedAt(activeTest ? now : (previousTest != null ? previousTest.getLastTestedAt() : null))
                    .testSupported(true)
                    .build();
        } catch (Exception ex) {
            long latencyMs = elapsedMs(startNs);
            return ServiceHealthDto.builder()
                    .serviceKey(PlatformServiceKey.WEBSOCKET)
                    .label("Temps réel (WebSocket)")
                    .description("Broker STOMP (/ws) pour la messagerie instantanée et les notifications.")
                    .status(ServiceHealthStatus.RED)
                    .statusLabel(statusToLabel(ServiceHealthStatus.RED))
                    .configured(true)
                    .latencyMs(latencyMs)
                    .summary("Échec d'émission sur le broker STOMP")
                    .detail("Erreur : " + truncate(ex.getMessage(), 160))
                    .lastCheckedAt(now)
                    .lastTestedAt(activeTest ? now : (previousTest != null ? previousTest.getLastTestedAt() : null))
                    .testSupported(true)
                    .build();
        }
    }

    private ServiceHealthDto executeExternalHttpProbe(
            PlatformServiceKey key,
            String label,
            String description,
            String url,
            HttpMethod method,
            HttpHeaders headers,
            boolean acceptClientErrorExceptAuth,
            String successSummary,
            String targetDetail,
            long startNs,
            LocalDateTime now
    ) {
        try {
            ResponseEntity<String> response = restTemplate.exchange(
                    url,
                    method,
                    new HttpEntity<>(headers),
                    String.class
            );
            long latencyMs = elapsedMs(startNs);
            int code = response.getStatusCode().value();
            return ServiceHealthDto.builder()
                    .serviceKey(key)
                    .label(label)
                    .description(description)
                    .status(ServiceHealthStatus.GREEN)
                    .statusLabel(statusToLabel(ServiceHealthStatus.GREEN))
                    .configured(true)
                    .latencyMs(latencyMs)
                    .summary(successSummary + " (HTTP " + code + ", " + latencyMs + " ms)")
                    .detail(targetDetail)
                    .lastCheckedAt(now)
                    .lastTestedAt(now)
                    .testSupported(true)
                    .build();
        } catch (HttpStatusCodeException ex) {
            long latencyMs = elapsedMs(startNs);
            int statusCode = ex.getStatusCode().value();
            boolean isAuthFailure = statusCode == 401 || statusCode == 403;
            boolean isReachableNonAuthClientError = acceptClientErrorExceptAuth && statusCode >= 400 && statusCode < 500 && !isAuthFailure;

            if (isReachableNonAuthClientError) {
                return ServiceHealthDto.builder()
                        .serviceKey(key)
                        .label(label)
                        .description(description)
                        .status(ServiceHealthStatus.GREEN)
                        .statusLabel(statusToLabel(ServiceHealthStatus.GREEN))
                        .configured(true)
                        .latencyMs(latencyMs)
                        .summary(successSummary + " (HTTP " + statusCode + ", " + latencyMs + " ms)")
                        .detail(targetDetail)
                        .lastCheckedAt(now)
                        .lastTestedAt(now)
                        .testSupported(true)
                        .build();
            }

            String summary = isAuthFailure
                    ? "Authentification refusée (HTTP " + statusCode + ")"
                    : "Erreur HTTP " + statusCode + " du service distant";

            return ServiceHealthDto.builder()
                    .serviceKey(key)
                    .label(label)
                    .description(description)
                    .status(ServiceHealthStatus.RED)
                    .statusLabel(statusToLabel(ServiceHealthStatus.RED))
                    .configured(true)
                    .latencyMs(latencyMs)
                    .summary(summary)
                    .detail(targetDetail + " • Réponse HTTP " + statusCode)
                    .lastCheckedAt(now)
                    .lastTestedAt(now)
                    .testSupported(true)
                    .build();
        } catch (RestClientException ex) {
            long latencyMs = elapsedMs(startNs);
            return ServiceHealthDto.builder()
                    .serviceKey(key)
                    .label(label)
                    .description(description)
                    .status(ServiceHealthStatus.RED)
                    .statusLabel(statusToLabel(ServiceHealthStatus.RED))
                    .configured(true)
                    .latencyMs(latencyMs)
                    .summary("Service injoignable (" + latencyMs + " ms)")
                    .detail(targetDetail + " • " + truncate(ex.getMessage(), 140))
                    .lastCheckedAt(now)
                    .lastTestedAt(now)
                    .testSupported(true)
                    .build();
        }
    }

    private String resolveDatabaseProduct() {
        try (Connection conn = dataSource.getConnection()) {
            String product = conn.getMetaData().getDatabaseProductName();
            String version = conn.getMetaData().getDatabaseProductVersion();
            if (isNotBlank(version)) {
                return product + " " + truncate(version, 30);
            }
            return product;
        } catch (Exception ex) {
            return "SQL";
        }
    }

    private String resolveDeployedVersion() {
        String envVersion = firstNonBlank(
                System.getenv("REVIBE_APP_VERSION"),
                System.getenv("APP_VERSION"),
                configuredAppVersion
        );
        if (envVersion != null) {
            return envVersion;
        }
        BuildProperties bp = buildPropertiesProvider.getIfAvailable();
        if (bp != null && isNotBlank(bp.getVersion())) {
            return bp.getVersion().trim();
        }
        String pkgVersion = getClass().getPackage() != null ? getClass().getPackage().getImplementationVersion() : null;
        return isNotBlank(pkgVersion) ? pkgVersion.trim() : "0.0.1-SNAPSHOT";
    }

    private LocalDateTime resolveLastDeployedAt(LocalDateTime serverStartedAt) {
        String envDeployedAt = firstNonBlank(
                System.getenv("REVIBE_DEPLOYED_AT"),
                System.getenv("APP_DEPLOYED_AT"),
                configuredDeployedAt
        );
        if (envDeployedAt != null) {
            try {
                return LocalDateTime.ofInstant(Instant.parse(envDeployedAt), ZoneId.systemDefault());
            } catch (Exception ignored) {
                try {
                    return LocalDateTime.parse(envDeployedAt);
                } catch (Exception ignored2) {
                    log.debug("Format REVIBE_DEPLOYED_AT non reconnu: {}", envDeployedAt);
                }
            }
        }
        BuildProperties bp = buildPropertiesProvider.getIfAvailable();
        if (bp != null && bp.getTime() != null) {
            return LocalDateTime.ofInstant(bp.getTime(), ZoneId.systemDefault());
        }
        return serverStartedAt;
    }

    private String resolveShortCommitSha() {
        String sha = firstNonBlank(
                System.getenv("RENDER_GIT_COMMIT"),
                System.getenv("GIT_COMMIT"),
                System.getenv("GITHUB_SHA")
        );
        if (sha == null) {
            return null;
        }
        return sha.length() > 8 ? sha.substring(0, 8) : sha;
    }

    private String resolveActiveEnvironment() {
        String[] profiles = environment.getActiveProfiles();
        if (profiles.length == 0) {
            return "default";
        }
        return String.join(", ", profiles);
    }

    private boolean isProdProfile() {
        return Arrays.stream(environment.getActiveProfiles())
                .anyMatch(p -> "prod".equalsIgnoreCase(p));
    }

    private List<SystemErrorDto> getRecentErrorsSince(LocalDateTime cutoff) {
        return systemErrorTracker.getRecentErrors().stream()
                .filter(e -> e.occurredAt() != null && !e.occurredAt().isBefore(cutoff))
                .map(e -> SystemErrorDto.builder()
                        .id(e.id())
                        .level(e.level())
                        .category(e.category())
                        .source(e.source())
                        .message(e.message())
                        .trackingId(e.trackingId())
                        .occurredAt(e.occurredAt())
                        .build())
                .toList();
    }

    private long countRecentErrorsByCategories(LocalDateTime now, Set<String> categories) {
        LocalDateTime cutoff = now.minusMinutes(RECENT_ERROR_WINDOW_MINUTES);
        return systemErrorTracker.getRecentErrors().stream()
                .filter(e -> e.occurredAt() != null && !e.occurredAt().isBefore(cutoff))
                .filter(e -> e.category() != null && categories.contains(e.category().toUpperCase(Locale.ROOT)))
                .count();
    }

    private String describeSmsTarget(OtpSmsConfigService.RuntimeSmsConfig cfg) {
        if (cfg.activeProvider() == SmsProviderType.TWILIO) {
            return "Fournisseur TWILIO • Hôte : api.twilio.com";
        }
        String host = extractHost(cfg.isIntechConfigured() ? cfg.intechApiUrl() : smsProperties.getApiUrl());
        return "Fournisseur " + cfg.activeProvider().name() + " • Hôte : " + host;
    }

    private static String extractHost(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return "non défini";
        }
        try {
            URI uri = URI.create(rawUrl.trim());
            return uri.getHost() != null ? uri.getHost() : rawUrl.trim();
        } catch (Exception ex) {
            return rawUrl.trim();
        }
    }

    private static String statusToLabel(ServiceHealthStatus status) {
        return switch (status) {
            case GREEN -> "Opérationnel";
            case ORANGE -> "Dégradé";
            case RED -> "En panne";
        };
    }

    private static long elapsedMs(long startNs) {
        return Math.max(0L, (System.nanoTime() - startNs) / 1_000_000L);
    }

    private static boolean isNotBlank(String value) {
        return value != null && !value.isBlank();
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) {
            if (isNotBlank(v)) {
                return v.trim();
            }
        }
        return null;
    }

    private static String truncate(String value, int maxLen) {
        if (value == null) return "";
        String trimmed = value.trim();
        return trimmed.length() <= maxLen ? trimmed : trimmed.substring(0, maxLen) + "…";
    }

    private static RestTemplate buildRestTemplate() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(PROBE_CONNECT_TIMEOUT_MS);
        factory.setReadTimeout(PROBE_READ_TIMEOUT_MS);
        return new RestTemplate(factory);
    }
}
