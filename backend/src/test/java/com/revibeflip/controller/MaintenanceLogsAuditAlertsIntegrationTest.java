package com.revibeflip.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.MaintainerAlertDtos.SendTestAlertRequest;
import com.revibeflip.dto.MaintainerAlertDtos.UpdateAlertConfigRequest;
import com.revibeflip.entity.AdminActionLog;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.AccountStatus;
import com.revibeflip.entity.enums.AdminPermission;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.repository.AdminActionLogRepository;
import com.revibeflip.repository.MaintainerAlertConfigRepository;
import com.revibeflip.repository.MaintainerAlertEventRepository;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.service.MaintainerAlertService;
import com.revibeflip.service.MaintainerEmailDispatcher;
import com.revibeflip.service.SystemErrorTracker;
import com.revibeflip.sms.SmsProvider;
import com.revibeflip.support.TestPhoneGenerator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class MaintenanceLogsAuditAlertsIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private AdminActionLogRepository adminActionLogRepository;
    @Autowired private MaintainerAlertConfigRepository alertConfigRepository;
    @Autowired private MaintainerAlertEventRepository alertEventRepository;
    @Autowired private SystemErrorTracker systemErrorTracker;
    @Autowired private MaintainerAlertService maintainerAlertService;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;

    @MockitoBean private SmsProvider smsProvider;
    @MockitoBean private MaintainerEmailDispatcher emailDispatcher;

    private User adminUser;
    private String adminToken;
    private String collabToken;

    @BeforeEach
    void setUp() {
        systemErrorTracker.clearErrors();
        maintainerAlertService.clearCooldownsAndCounters();
        alertEventRepository.deleteAll();
        alertConfigRepository.deleteAll();
        adminActionLogRepository.deleteAll();

        when(smsProvider.isConfigured()).thenReturn(true);
        doNothing().when(smsProvider).sendSms(anyString(), anyString());
        when(emailDispatcher.sendEmail(anyString(), anyString(), anyString(), any()))
                .thenReturn(new MaintainerEmailDispatcher.EmailDispatchResult(true, "Email transmis (HTTP 200)."));

        adminUser = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .email("mainteneur.test+" + System.nanoTime() + "@revibeflip.com")
                .firstName("Mainteneur")
                .lastName("Obs")
                .password(passwordEncoder.encode("Admin1234!"))
                .role(Role.ROLE_ADMIN)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .build());
        adminToken = jwtUtil.generateToken(adminUser, adminUser.getId(), adminUser.getRole().name(), adminUser.getFullName());

        User collab = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22178"))
                .firstName("Collab")
                .lastName("Denied")
                .password(passwordEncoder.encode("Collab123!"))
                .role(Role.ROLE_COLLABORATOR)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .adminPermissions(Set.of(AdminPermission.DASHBOARD))
                .build());
        collabToken = jwtUtil.generateToken(collab, collab.getId(), collab.getRole().name(), collab.getFullName());
    }

    @Test
    @DisplayName("CA1 : Journaux d'erreurs récentes exposent date, niveau et identifiant de suivi avec filtres")
    void shouldListAndFilterRecentErrorsByLevelCategoryDateAndTrackingId() throws Exception {
        systemErrorTracker.recordError("CRITICAL", "DATABASE_ERROR", "SQL", "Connexion pool saturé", "TRK-CRIT-001");
        systemErrorTracker.recordError("ERROR", "PAYMENT_FAILED", "PaymentService", "Paiement refusé sur PayTech", "TRK-PAY-002");
        systemErrorTracker.recordError("WARN", "DATABASE_CONFLICT", "SQL", "Doublon clé unique ignoré", "TRK-WARN-003");

        String today = LocalDate.now().toString();

        mockMvc.perform(get("/api/admin/maintenance/logs")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("level", "CRITICAL")
                        .param("from", today)
                        .param("to", today))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].level").value("CRITICAL"))
                .andExpect(jsonPath("$.data[0].trackingId").value("TRK-CRIT-001"))
                .andExpect(jsonPath("$.data[0].occurredAt").isNotEmpty());

        mockMvc.perform(get("/api/admin/maintenance/logs")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("query", "TRK-PAY-002"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].category").value("PAYMENT_FAILED"))
                .andExpect(jsonPath("$.data[0].level").value("ERROR"));
    }

    @Test
    @DisplayName("CA2 : Le journal d'audit unifié affiche et filtre les actions Espace Admin et Espace Mainteneur")
    void shouldReturnAndFilterAuditLogsForAdminAndMaintainerSpaces() throws Exception {
        adminActionLogRepository.save(AdminActionLog.builder()
                .admin(adminUser)
                .actionType("USER_SUSPEND")
                .targetType("USER")
                .targetId("42")
                .details("Suspension administrateur d'un compte frauduleux")
                .createdAt(LocalDateTime.now().minusMinutes(2))
                .build());

        adminActionLogRepository.save(AdminActionLog.builder()
                .admin(adminUser)
                .actionType("MAINTENANCE_PAYOUT_RETRY")
                .targetType("ORDER")
                .targetId("99")
                .details("Relance mainteneur de libération de fonds bloquée")
                .createdAt(LocalDateTime.now().minusMinutes(1))
                .build());

        adminActionLogRepository.save(AdminActionLog.builder()
                .admin(adminUser)
                .actionType("PLATFORM_STATUS_UPDATE")
                .targetType("PLATFORM")
                .targetId("GLOBAL")
                .details("Activation du mode maintenance global")
                .createdAt(LocalDateTime.now())
                .build());

        // Tous les espaces
        mockMvc.perform(get("/api/admin/audit-logs")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content", hasSize(3)))
                .andExpect(jsonPath("$.data.content[?(@.space=='ADMIN')]", hasSize(1)))
                .andExpect(jsonPath("$.data.content[?(@.space=='MAINTAINER')]", hasSize(2)));

        // Filtre MAINTAINER uniquement
        mockMvc.perform(get("/api/admin/audit-logs")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("space", "MAINTAINER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content", hasSize(2)))
                .andExpect(jsonPath("$.data.content[*].space", everyItem(is("MAINTAINER"))));

        // Filtre ADMIN uniquement
        mockMvc.perform(get("/api/admin/audit-logs")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("space", "ADMIN"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content", hasSize(1)))
                .andExpect(jsonPath("$.data.content[0].actionType").value("USER_SUSPEND"));
    }

    @Test
    @DisplayName("CA3 : Alerte Email et SMS envoyée quand les paiements échouent plusieurs fois ou qu'un service tombe")
    void shouldSendAlertByEmailAndSmsOnRepeatedPaymentFailuresAndServiceDown() throws Exception {
        UpdateAlertConfigRequest cfgReq = new UpdateAlertConfigRequest();
        cfgReq.setEnabled(true);
        cfgReq.setAlertEmail("alerte.mainteneur@revibeflip.com");
        cfgReq.setAlertPhone("+221770001122");
        cfgReq.setEmailEnabled(true);
        cfgReq.setSmsEnabled(true);
        cfgReq.setEmailWebhookUrl("https://hooks.example.com/email-secret-token");
        cfgReq.setPaymentFailureThreshold(3);
        cfgReq.setPaymentFailureWindowMinutes(15);
        cfgReq.setCooldownMinutes(10);

        mockMvc.perform(put("/api/admin/maintenance/alerts/config")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(cfgReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hasEmailWebhook").value(true))
                .andExpect(jsonPath("$.data.emailWebhookHost").value("hooks.example.com"))
                // Le secret du webhook ne doit jamais fuiter
                .andExpect(content().string(not(containsString("email-secret-token"))));

        // 1er et 2e échecs : sous le seuil de 3 -> aucune alerte envoyée
        maintainerAlertService.recordPaymentFailure("CMD-1", "Refus wallet", "TRK-P1");
        maintainerAlertService.recordPaymentFailure("CMD-2", "Refus carte", "TRK-P2");
        verify(smsProvider, never()).sendSms(anyString(), anyString());
        verify(emailDispatcher, never()).sendEmail(anyString(), anyString(), anyString(), any());

        // 3e échec : seuil atteint -> alerte SMS + Email déclenchée
        maintainerAlertService.recordPaymentFailure("CMD-3", "Timeout PayTech", "TRK-P3");
        verify(smsProvider, times(1)).sendSms(eq("+221770001122"), contains("3 échecs"));
        verify(emailDispatcher, times(1)).sendEmail(
                eq("alerte.mainteneur@revibeflip.com"),
                contains("3 échecs"),
                contains("TRK-P3"),
                eq("https://hooks.example.com/email-secret-token")
        );

        // Chute d'un service -> alerte immédiate SMS + Email
        maintainerAlertService.recordServiceDown("PAYTECH", "HTTP 503 Service Unavailable", "TRK-SVC-503");
        verify(smsProvider, times(1)).sendSms(eq("+221770001122"), contains("PAYTECH"));
        verify(emailDispatcher, times(1)).sendEmail(
                eq("alerte.mainteneur@revibeflip.com"),
                contains("PAYTECH"),
                contains("TRK-SVC-503"),
                any()
        );

        // Historique des alertes consultable dans l'interface
        mockMvc.perform(get("/api/admin/maintenance/alerts")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.data[0].deliveryStatus").value("SENT"));

        // Envoi manuel d'une alerte de test
        SendTestAlertRequest testReq = new SendTestAlertRequest("BOTH", null);
        mockMvc.perform(post("/api/admin/maintenance/alerts/test")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(testReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.alertType").value("TEST_ALERT"))
                .andExpect(jsonPath("$.data.deliveryStatus").value("SENT"));

        assertThat(alertEventRepository.count()).isEqualTo(3);
    }

    @Test
    @DisplayName("RBAC : un collaborateur sans rôle mainteneur reçoit 403 sur journaux et alertes")
    void shouldForbidLogsAndAlertsForNonMaintainer() throws Exception {
        mockMvc.perform(get("/api/admin/maintenance/logs")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/maintenance/alerts/config")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/maintenance/alerts/test")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());
    }
}
