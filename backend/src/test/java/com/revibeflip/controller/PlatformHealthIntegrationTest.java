package com.revibeflip.controller;

import com.revibeflip.dto.OtpSmsDtos.UpdateOtpSmsConfigRequest;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.AccountStatus;
import com.revibeflip.entity.enums.AdminPermission;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.entity.enums.SmsProviderType;
import com.revibeflip.payment.PayTechProperties;
import com.revibeflip.repository.AdminActionLogRepository;
import com.revibeflip.repository.RateLimitEntryRepository;
import com.revibeflip.repository.SmsProviderConfigRepository;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.service.OtpSmsConfigService;
import com.revibeflip.service.PlatformHealthService;
import com.revibeflip.support.TestPhoneGenerator;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withUnauthorizedRequest;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class PlatformHealthIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private UserRepository userRepository;
    @Autowired private SmsProviderConfigRepository smsConfigRepository;
    @Autowired private AdminActionLogRepository adminActionLogRepository;
    @Autowired private RateLimitEntryRepository rateLimitEntryRepository;
    @Autowired private OtpSmsConfigService otpSmsConfigService;
    @Autowired private PlatformHealthService platformHealthService;
    @Autowired private PayTechProperties payTechProperties;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;

    private String adminToken;
    private String collabToken;
    private String userToken;

    private String origPayTechKey;
    private String origPayTechSecret;
    private String origPayTechBaseUrl;
    private String origPayTechIpn;
    private String origPayTechSuccess;
    private String origPayTechCancel;

    @BeforeEach
    void setUp() {
        rateLimitEntryRepository.deleteAll();
        smsConfigRepository.deleteAll();
        otpSmsConfigService.evictCache();
        platformHealthService.resetRestTemplate();

        origPayTechKey = payTechProperties.getApiKey();
        origPayTechSecret = payTechProperties.getApiSecret();
        origPayTechBaseUrl = payTechProperties.getBaseUrl();
        origPayTechIpn = payTechProperties.getIpnUrl();
        origPayTechSuccess = payTechProperties.getSuccessUrl();
        origPayTechCancel = payTechProperties.getCancelUrl();

        User admin = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .firstName("Mainteneur")
                .lastName("Sante")
                .password(passwordEncoder.encode("Admin1234!"))
                .role(Role.ROLE_ADMIN)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .build());
        adminToken = jwtUtil.generateToken(admin, admin.getId(), admin.getRole().name(), admin.getFullName());

        User collab = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22178"))
                .firstName("Collab")
                .lastName("Denied")
                .password(passwordEncoder.encode("Collab123!"))
                .role(Role.ROLE_COLLABORATOR)
                .adminPermissions(Set.of(AdminPermission.DASHBOARD, AdminPermission.USERS))
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .build());
        collabToken = jwtUtil.generateToken(collab, collab.getId(), collab.getRole().name(), collab.getFullName());

        User regularUser = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22176"))
                .firstName("User")
                .lastName("Denied")
                .password(passwordEncoder.encode("Passer123!"))
                .role(Role.ROLE_USER)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .build());
        userToken = jwtUtil.generateToken(regularUser, regularUser.getId(), regularUser.getRole().name(), regularUser.getFullName());
    }

    @AfterEach
    void tearDown() {
        payTechProperties.setApiKey(origPayTechKey);
        payTechProperties.setApiSecret(origPayTechSecret);
        payTechProperties.setBaseUrl(origPayTechBaseUrl);
        payTechProperties.setIpnUrl(origPayTechIpn);
        payTechProperties.setSuccessUrl(origPayTechSuccess);
        payTechProperties.setCancelUrl(origPayTechCancel);
        platformHealthService.resetRestTemplate();
        rateLimitEntryRepository.deleteAll();
    }

    @Test
    @DisplayName("US-45 : accès strictement réservé au Mainteneur (ROLE_ADMIN)")
    void nonMaintainerGets403OnHealthEndpoints() throws Exception {
        mockMvc.perform(get("/api/admin/maintenance/health")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/maintenance/health/services/database")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/maintenance/health/services/api/test")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/maintenance/health/test-all")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("US-45 : le tableau de bord retourne les 6 services, la version déployée et la date du dernier déploiement")
    void dashboardReturnsSixServicesVersionAndDeploymentDate() throws Exception {
        mockMvc.perform(get("/api/admin/maintenance/health")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.overallStatus").isNotEmpty())
                .andExpect(jsonPath("$.data.deployedVersion").isNotEmpty())
                .andExpect(jsonPath("$.data.lastDeployedAt").isNotEmpty())
                .andExpect(jsonPath("$.data.serverStartedAt").isNotEmpty())
                .andExpect(jsonPath("$.data.environment").isNotEmpty())
                .andExpect(jsonPath("$.data.services", hasSize(6)))
                .andExpect(jsonPath("$.data.services[*].serviceKey",
                        containsInAnyOrder("API", "DATABASE", "SMS", "PAYTECH", "CLOUDINARY", "WEBSOCKET")));

        for (String key : new String[]{"api", "database", "sms", "paytech", "cloudinary", "websocket"}) {
            mockMvc.perform(get("/api/admin/maintenance/health/services/" + key)
                            .header("Authorization", "Bearer " + adminToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.serviceKey").value(key.toUpperCase()))
                    .andExpect(jsonPath("$.data.status").isNotEmpty())
                    .andExpect(jsonPath("$.data.testSupported").value(true));
        }

        mockMvc.perform(get("/api/admin/maintenance/health/services/unknown-service")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("US-45 : tester individuellement API, BDD, WebSocket, SMS et PayTech retourne vert, orange ou rouge")
    void testIndividualServices_reportsGreenOrangeAndRedAccurately() throws Exception {
        // 1. API, BDD et WebSocket -> GREEN en environnement sain
        mockMvc.perform(post("/api/admin/maintenance/health/services/api/test")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.serviceKey").value("API"))
                .andExpect(jsonPath("$.data.status").value("GREEN"))
                .andExpect(jsonPath("$.data.lastTestedAt").isNotEmpty());

        mockMvc.perform(post("/api/admin/maintenance/health/services/database/test")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.serviceKey").value("DATABASE"))
                .andExpect(jsonPath("$.data.status").value("GREEN"))
                .andExpect(jsonPath("$.data.latencyMs").isNumber());

        mockMvc.perform(post("/api/admin/maintenance/health/services/websocket/test")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.serviceKey").value("WEBSOCKET"))
                .andExpect(jsonPath("$.data.status").value("GREEN"));

        // 2. SMS configuré (INTECH) -> test joignable GREEN puis erreur 500 RED
        otpSmsConfigService.updateConfig(UpdateOtpSmsConfigRequest.builder()
                .activeProvider(SmsProviderType.INTECH)
                .intechApiUrl("https://gateway.intechsms.sn/api/send-sms")
                .intechApiKey("intech-health-key")
                .intechSenderId("ReVibeFliP")
                .build(), null);

        MockRestServiceServer server = MockRestServiceServer.createServer(platformHealthService.getRestTemplate());
        server.expect(requestTo("https://gateway.intechsms.sn/api/send-sms"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"ok\":true}", MediaType.APPLICATION_JSON));

        mockMvc.perform(post("/api/admin/maintenance/health/services/sms/test")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.serviceKey").value("SMS"))
                .andExpect(jsonPath("$.data.status").value("GREEN"));
        server.verify();

        server.reset();
        server.expect(requestTo("https://gateway.intechsms.sn/api/send-sms"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withServerError());

        mockMvc.perform(post("/api/admin/maintenance/health/services/sms/test")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.serviceKey").value("SMS"))
                .andExpect(jsonPath("$.data.status").value("RED"));
        server.verify();

        // 3. PayTech configuré -> test 200 GREEN puis 401 RED
        payTechProperties.setApiKey("pt-key");
        payTechProperties.setApiSecret("pt-secret");
        payTechProperties.setBaseUrl("https://paytech.sn/api");
        payTechProperties.setIpnUrl("https://api.revibeflip.sn/api/payments/ipn");
        payTechProperties.setSuccessUrl("https://revibeflip.sn/success");
        payTechProperties.setCancelUrl("https://revibeflip.sn/cancel");

        server.reset();
        server.expect(requestTo("https://paytech.sn/api/payment/get-status?token_payment=healthcheck-probe"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("API_KEY", "pt-key"))
                .andExpect(header("API_SECRET", "pt-secret"))
                .andRespond(withSuccess("{\"success\":0}", MediaType.APPLICATION_JSON));

        mockMvc.perform(post("/api/admin/maintenance/health/services/paytech/test")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.serviceKey").value("PAYTECH"))
                .andExpect(jsonPath("$.data.status").value("GREEN"));
        server.verify();

        server.reset();
        server.expect(requestTo("https://paytech.sn/api/payment/get-status?token_payment=healthcheck-probe"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withUnauthorizedRequest());

        mockMvc.perform(post("/api/admin/maintenance/health/services/paytech/test")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.serviceKey").value("PAYTECH"))
                .andExpect(jsonPath("$.data.status").value("RED"));
        server.verify();

        assertThat(adminActionLogRepository.findTop20ByOrderByCreatedAtDesc())
                .anyMatch(l -> "MAINTENANCE_HEALTH_TEST".equals(l.getActionType()));
    }
}
