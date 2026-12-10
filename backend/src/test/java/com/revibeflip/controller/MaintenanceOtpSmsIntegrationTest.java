package com.revibeflip.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.OtpSmsDtos.SendTestSmsRequest;
import com.revibeflip.dto.OtpSmsDtos.UpdateOtpSmsConfigRequest;
import com.revibeflip.dto.RegisterRequest;
import com.revibeflip.entity.SmsProviderConfig;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.AccountStatus;
import com.revibeflip.entity.enums.AdminPermission;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.entity.enums.SmsProviderType;
import com.revibeflip.repository.AdminActionLogRepository;
import com.revibeflip.repository.RateLimitEntryRepository;
import com.revibeflip.repository.SmsProviderConfigRepository;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.service.OtpSmsConfigService;
import com.revibeflip.sms.ConfigurableHttpSmsProvider;
import com.revibeflip.sms.SmsHttpTransport;
import com.revibeflip.support.TestPhoneGenerator;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.RestTemplate;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class MaintenanceOtpSmsIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private SmsProviderConfigRepository configRepository;
    @Autowired private AdminActionLogRepository adminActionLogRepository;
    @Autowired private RateLimitEntryRepository rateLimitEntryRepository;
    @Autowired private OtpSmsConfigService otpSmsConfigService;
    @Autowired private ConfigurableHttpSmsProvider configurableHttpSmsProvider;
    @Autowired private SmsHttpTransport smsHttpTransport;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;

    private String adminToken;
    private String collabToken;
    private String userToken;

    @BeforeEach
    void setUp() {
        rateLimitEntryRepository.deleteAll();
        configRepository.deleteAll();
        otpSmsConfigService.evictCache();

        User admin = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .firstName("Mainteneur")
                .lastName("Sms")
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

        User user = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22176"))
                .firstName("User")
                .lastName("Denied")
                .password(passwordEncoder.encode("Passer123!"))
                .role(Role.ROLE_USER)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .build());
        userToken = jwtUtil.generateToken(user, user.getId(), user.getRole().name(), user.getFullName());
    }

    @AfterEach
    void tearDown() {
        rateLimitEntryRepository.deleteAll();
    }

    @Test
    @DisplayName("Accès réservé : collaborateur et utilisateur ordinaire reçoivent 403 Forbidden")
    void nonMaintainerGets403OnOtpSmsEndpoints() throws Exception {
        mockMvc.perform(get("/api/admin/maintenance/otp-sms")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/admin/maintenance/otp-sms")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activeProvider\":\"INTECH\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/maintenance/otp-sms/test")
                        .header("Authorization", "Bearer " + collabToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"provider\":\"INTECH\",\"phone\":\"+221771234567\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Fournisseur non configuré refusé avec conservation du fournisseur actif")
    void activatingUnconfiguredProviderIsRejectedAndKeepsCurrentActive() throws Exception {
        UpdateOtpSmsConfigRequest req = UpdateOtpSmsConfigRequest.builder()
                .activeProvider(SmsProviderType.TWILIO)
                .build();

        mockMvc.perform(put("/api/admin/maintenance/otp-sms")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("TWILIO")));

        // Le fournisseur actif reste INTECH
        mockMvc.perform(get("/api/admin/maintenance/otp-sms")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.activeProvider").value("INTECH"));
    }

    @Test
    @DisplayName("Stockage chiffré, masquage des clés, journalisation et bascule dynamique INTECH <-> TWILIO pour les OTP")
    void configureSecretsSwitchProvidersAndSendOtpsDynamically() throws Exception {
        // 1. Configurer et activer INTECH
        UpdateOtpSmsConfigRequest intechReq = UpdateOtpSmsConfigRequest.builder()
                .activeProvider(SmsProviderType.INTECH)
                .intechApiUrl("https://gateway.intechsms.sn/api/send-sms")
                .intechApiKey("intech-super-secret-key")
                .intechSenderId("ReVibeFliP")
                .build();

        String intechRes = mockMvc.perform(put("/api/admin/maintenance/otp-sms")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(intechReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.activeProvider").value("INTECH"))
                .andExpect(jsonPath("$.data.hasIntechApiKey").value(true))
                .andExpect(jsonPath("$.data.intechConfigured").value(true))
                .andReturn().getResponse().getContentAsString();

        assertThat(intechRes).doesNotContain("intech-super-secret-key");

        SmsProviderConfig savedEntity = configRepository.findFirstByOrderByIdAsc().orElseThrow();
        assertThat(savedEntity.getIntechApiKeyEncrypted()).startsWith("enc:v1:");
        assertThat(savedEntity.getIntechApiKeyEncrypted()).doesNotContain("intech-super-secret-key");

        // 2. Configurer et basculer vers TWILIO
        UpdateOtpSmsConfigRequest twilioReq = UpdateOtpSmsConfigRequest.builder()
                .activeProvider(SmsProviderType.TWILIO)
                .twilioAccountSid("AC1234567890SECRET")
                .twilioAuthToken("TWILIO_AUTH_SECRET_XYZ")
                .twilioFromNumber("+15005550006")
                .build();

        String twilioRes = mockMvc.perform(put("/api/admin/maintenance/otp-sms")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(twilioReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.activeProvider").value("TWILIO"))
                .andExpect(jsonPath("$.data.hasTwilioAccountSid").value(true))
                .andExpect(jsonPath("$.data.hasTwilioAuthToken").value(true))
                .andExpect(jsonPath("$.data.twilioConfigured").value(true))
                .andReturn().getResponse().getContentAsString();

        assertThat(twilioRes).doesNotContain("AC1234567890SECRET");
        assertThat(twilioRes).doesNotContain("TWILIO_AUTH_SECRET_XYZ");

        // Vérifier que GET ne réaffiche jamais les clés en clair
        String getRes = mockMvc.perform(get("/api/admin/maintenance/otp-sms")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.activeProvider").value("TWILIO"))
                .andReturn().getResponse().getContentAsString();

        assertThat(getRes).doesNotContain("intech-super-secret-key");
        assertThat(getRes).doesNotContain("AC1234567890SECRET");
        assertThat(getRes).doesNotContain("TWILIO_AUTH_SECRET_XYZ");

        // Audit journalisé (qui, quand, ancien et nouveau fournisseur)
        assertThat(adminActionLogRepository.findTop20ByOrderByCreatedAtDesc())
                .anyMatch(l -> "MAINTENANCE_OTP_PROVIDER_UPDATE".equals(l.getActionType())
                        && l.getDetails().contains("ancien fournisseur=INTECH")
                        && l.getDetails().contains("nouveau fournisseur=TWILIO")
                        && !l.getDetails().contains("TWILIO_AUTH_SECRET_XYZ"));

        // 3. Vérifier que le prochain OTP d'inscription part bien via TWILIO
        RestTemplate providerRest = (RestTemplate) ReflectionTestUtils.getField(configurableHttpSmsProvider, "restTemplate");
        MockRestServiceServer otpServer = MockRestServiceServer.createServer(providerRest);

        String regPhone1 = TestPhoneGenerator.nextPhone("+22177");
        otpServer.expect(requestTo("https://api.twilio.com/2010-04-01/Accounts/AC1234567890SECRET/Messages.json"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, containsString("Basic ")))
                .andRespond(withSuccess("{\"sid\":\"SM123\"}", MediaType.APPLICATION_JSON));

        RegisterRequest reg1 = new RegisterRequest();
        reg1.setPhone(regPhone1);
        reg1.setPassword("Passer123!");
        reg1.setFirstName("Awa");
        reg1.setLastName("Diop");

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reg1)))
                .andExpect(status().isOk());

        otpServer.verify();

        // 4. Rebasculer sur INTECH sans redéployer (sans ressaisir la clé INTECH déjà stockée)
        otpServer.reset();
        UpdateOtpSmsConfigRequest backToIntech = UpdateOtpSmsConfigRequest.builder()
                .activeProvider(SmsProviderType.INTECH)
                .build();

        mockMvc.perform(put("/api/admin/maintenance/otp-sms")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(backToIntech)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.activeProvider").value("INTECH"));

        String regPhone2 = TestPhoneGenerator.nextPhone("+22178");
        otpServer.expect(requestTo("https://gateway.intechsms.sn/api/send-sms"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath("$.app_key").value("intech-super-secret-key"))
                .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath("$.msisdn[0]").value(regPhone2))
                .andRespond(withSuccess("{\"status\":\"ok\"}", MediaType.APPLICATION_JSON));

        RegisterRequest reg2 = new RegisterRequest();
        reg2.setPhone(regPhone2);
        reg2.setPassword("Passer123!");
        reg2.setFirstName("Mamadou");
        reg2.setLastName("Fall");

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reg2)))
                .andExpect(status().isOk());

        otpServer.verify();
    }

    @Test
    @DisplayName("Envoi d'un SMS de test via le fournisseur choisi (succès et échec)")
    void sendTestSms_reportsSuccessAndFailureClearly() throws Exception {
        // Enregistrer TWILIO + INTECH
        UpdateOtpSmsConfigRequest setup = UpdateOtpSmsConfigRequest.builder()
                .activeProvider(SmsProviderType.INTECH)
                .intechApiUrl("https://gateway.intechsms.sn/api/send-sms")
                .intechApiKey("intech-key-test")
                .intechSenderId("ReVibeFliP")
                .twilioAccountSid("AC_TEST_SID")
                .twilioAuthToken("TEST_AUTH_TOKEN")
                .twilioFromNumber("+15005550006")
                .build();

        mockMvc.perform(put("/api/admin/maintenance/otp-sms")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(setup)))
                .andExpect(status().isOk());

        MockRestServiceServer transportServer = MockRestServiceServer.createServer(smsHttpTransport.getRestTemplate());

        // 1. Succès via TWILIO
        transportServer.expect(requestTo("https://api.twilio.com/2010-04-01/Accounts/AC_TEST_SID/Messages.json"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"sid\":\"SM_TEST\"}", MediaType.APPLICATION_JSON));

        SendTestSmsRequest okReq = SendTestSmsRequest.builder()
                .provider(SmsProviderType.TWILIO)
                .phone("+221771112233")
                .build();

        mockMvc.perform(post("/api/admin/maintenance/otp-sms/test")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(okReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.success").value(true))
                .andExpect(jsonPath("$.data.provider").value("TWILIO"));

        transportServer.verify();

        // 2. Échec via INTECH -> retourne success=false avec message clair
        transportServer.reset();
        transportServer.expect(requestTo("https://gateway.intechsms.sn/api/send-sms"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withServerError());

        SendTestSmsRequest failReq = SendTestSmsRequest.builder()
                .provider(SmsProviderType.INTECH)
                .phone("+221771112233")
                .build();

        mockMvc.perform(post("/api/admin/maintenance/otp-sms/test")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(failReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.success").value(false))
                .andExpect(jsonPath("$.data.provider").value("INTECH"));

        transportServer.verify();
    }
}
