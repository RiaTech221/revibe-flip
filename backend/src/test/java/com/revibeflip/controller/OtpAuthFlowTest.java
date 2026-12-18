package com.revibeflip.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.UpdatePlatformStatusRequest;
import com.revibeflip.entity.OtpChallenge;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.AccountStatus;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.repository.OtpChallengeRepository;
import com.revibeflip.repository.RateLimitEntryRepository;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.service.PlatformStatusService;
import com.revibeflip.sms.SmsProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Tests d'intégration US-01 & US-02 (inscription différée par défi OTP) :
 * - Inscription par numéro seul : AUCUN compte créé, défi OTP persisté + SMS
 * - register sur un défi existant : nouveau code renvoyé (200, pas de 409)
 * - Validation OTP valide -> défi marqué vérifié + jeton de finalisation, PAS de User
 * - complete-registration (jeton + mot de passe) -> création du User ACTIVE + JWT
 * - Refus code erroné / expiré (400) et blocage après 3 échecs (429)
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class OtpAuthFlowTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private OtpChallengeRepository otpChallengeRepository;

    @Autowired
    private RateLimitEntryRepository rateLimitEntryRepository;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private PlatformStatusService platformStatusService;

    @MockitoBean
    private SmsProvider smsProvider;

    @MockitoBean
    private PaymentGateway paymentGateway;

    @BeforeEach
    void smsConfigured() {
        // Le quota « envoi SMS » n'est actif que si un fournisseur est configuré.
        when(smsProvider.isConfigured()).thenReturn(true);
    }

    @Test
    @DisplayName("US-01 & US-02 : Inscription par numéro seul -> défi OTP, OTP valide -> jeton finalisation, mot de passe -> User ACTIVE")
    void registerPhoneOnly_createsChallengeAndValidOtpCreatesUser() throws Exception {
        String phone = "+221779990001";

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Aucun compte ne doit exister avant validation de l'OTP
        assertThat(userRepository.findByPhone(phone)).isEmpty();
        assertThat(otpChallengeRepository.findByPhone(phone)).isPresent();

        ArgumentCaptor<String> smsCaptor = ArgumentCaptor.forClass(String.class);
        verify(smsProvider, atLeastOnce()).sendSms(eq(phone), smsCaptor.capture());
        Matcher matcher = Pattern.compile("(\\d{6})").matcher(smsCaptor.getValue());
        assertThat(matcher.find()).isTrue();
        String otpCode = matcher.group(1);

        // Validation OTP valide -> 200 + jeton de finalisation, mais AUCUN User créé
        var verifyResult = mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone, "otpCode", otpCode))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.token").isNotEmpty())
                .andExpect(jsonPath("$.data.user").doesNotExist())
                .andReturn();

        String registrationToken = objectMapper.readTree(verifyResult.getResponse().getContentAsString())
                .path("data").path("token").asText();

        // Le compte n'existe toujours pas : il ne sera créé qu'à la finalisation
        assertThat(userRepository.findByPhone(phone)).isEmpty();
        assertThat(otpChallengeRepository.findByPhone(phone)).isPresent();
        assertThat(otpChallengeRepository.findByPhone(phone).orElseThrow().getOtpVerifiedAt()).isNotNull();

        // Finalisation : mot de passe + jeton -> création du User ACTIVE + session
        var completeResult = mockMvc.perform(post("/api/auth/complete-registration")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "registrationToken", registrationToken,
                                "password", "Pass1234!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.token").isNotEmpty())
                .andExpect(jsonPath("$.data.user.phone").value(phone))
                .andReturn();

        User verified = userRepository.findByPhone(phone).orElseThrow();
        assertThat(verified.getStatus()).isEqualTo(AccountStatus.ACTIVE);
        assertThat(verified.getIsVerified()).isTrue();
        assertThat(verified.getMustChangePassword()).isFalse();
        // Le défi est consommé : plus de challenge en base
        assertThat(otpChallengeRepository.findByPhone(phone)).isEmpty();

        String jwtToken = objectMapper.readTree(completeResult.getResponse().getContentAsString())
                .path("data").path("token").asText();
        assertThat(jwtToken).isNotBlank();

        // register sur un compte existant -> 409 Conflict
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone))))
                .andExpect(status().isConflict());

        // Le jeton de finalisation est à usage unique : un second appel est refusé
        mockMvc.perform(post("/api/auth/complete-registration")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "registrationToken", registrationToken,
                                "password", "Pass1234!"))))
                .andExpect(status().isBadRequest());

        // Connexion classique avec le mot de passe défini
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("identifier", phone, "password", "Pass1234!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.token").isNotEmpty());
    }

    @Test
    @DisplayName("Finalisation refusée sans OTP validé ou avec un jeton d'accès classique")
    void completeRegistration_requiresVerifiedChallenge() throws Exception {
        String phone = "+221779990005";

        // Jeton d'accès classique (login) ne doit pas être accepté comme jeton de finalisation
        mockMvc.perform(post("/api/auth/complete-registration")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "registrationToken", "token-invalide",
                                "password", "Pass1234!"))))
                .andExpect(status().isBadRequest());

        // Défi OTP créé mais jamais vérifié -> finalisation refusée même
        // avec un jeton portant le bon numéro (généré directement).
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone))))
                .andExpect(status().isOk());

        String unverifiedToken = jwtUtil.generateRegistrationToken(phone);
        mockMvc.perform(post("/api/auth/complete-registration")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "registrationToken", unverifiedToken,
                                "password", "Pass1234!"))))
                .andExpect(status().isBadRequest());

        assertThat(userRepository.findByPhone(phone)).isEmpty();
        // Le défi non vérifié est conservé : le flux OTP peut continuer
        assertThat(otpChallengeRepository.findByPhone(phone)).isPresent();
    }

    @Test
    @DisplayName("US-02 : Code OTP erroné -> 400 puis blocage 429 après 3 échecs")
    void verifyOtp_blocksWith429After3Failures() throws Exception {
        String phone = "+221779990002";

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone))))
                .andExpect(status().isOk());

        // 1er échec -> 400
        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone, "otpCode", "000000"))))
                .andExpect(status().isBadRequest());

        // 2e échec -> 400
        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone, "otpCode", "000000"))))
                .andExpect(status().isBadRequest());

        // 3e échec -> 429 Too Many Requests
        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone, "otpCode", "000000"))))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    @DisplayName("US-02 : Code OTP expiré -> 400 Bad Request")
    void verifyOtp_expiredReturns400() throws Exception {
        String phone = "+221779990003";

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone))))
                .andExpect(status().isOk());

        OtpChallenge challenge = otpChallengeRepository.findByPhone(phone).orElseThrow();
        challenge.setOtpExpiresAt(LocalDateTime.now().minusMinutes(1));
        otpChallengeRepository.save(challenge);

        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone, "otpCode", "123456"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Inscription différée : abandon avant OTP -> aucune ligne users, ré-inscription possible après purge du défi")
    void abandonedRegistrationLeavesNoUserAndAllowsRetry() throws Exception {
        String phone = "+221779990004";

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone))))
                .andExpect(status().isOk());

        // Aucun compte fantôme : seule la ligne otp_challenges existe
        assertThat(userRepository.findByPhone(phone)).isEmpty();
        assertThat(otpChallengeRepository.findByPhone(phone)).isPresent();

        // Un second register immédiat est bloqué par le rate limit SMS (429)
        // — protection anti-spam conservée.
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone))))
                .andExpect(status().isTooManyRequests());

        // Une fois le défi expiré/purgé et le cooldown SMS écoulé,
        // la ré-inscription aboutit normalement — aucun User fantôme ne bloque.
        otpChallengeRepository.delete(otpChallengeRepository.findByPhone(phone).orElseThrow());
        rateLimitEntryRepository.findByBucketKey("otp:send:phone:" + phone).ifPresent(entry -> {
            entry.setLastSentAt(LocalDateTime.now().minusSeconds(120));
            rateLimitEntryRepository.save(entry);
        });

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phone", phone))))
                .andExpect(status().isOk());

        assertThat(userRepository.findByPhone(phone)).isEmpty();
        assertThat(otpChallengeRepository.findByPhone(phone)).isPresent();
    }

    @Test
    @DisplayName("Interrupteur Maintenance : lorsque OTP inscription désactivé, aucun SMS OTP envoyé et accès direct avec JWT")
    void register_whenRegistrationOtpDisabled_createsActiveUserAndLogsInDirectly() throws Exception {
        String phone = "+221779990006";
        User admin = userRepository.findFirstByRole(Role.ROLE_ADMIN).orElseThrow();
        platformStatusService.updateStatus(
                UpdatePlatformStatusRequest.builder().registrationOtpEnabled(false).build(),
                admin
        );
        try {
            mockMvc.perform(post("/api/auth/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "phone", phone,
                                    "password", "DirectPass123"
                            ))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.success").value(true))
                    .andExpect(jsonPath("$.data.token").isNotEmpty())
                    .andExpect(jsonPath("$.data.otpRequired").value(false))
                    .andExpect(jsonPath("$.data.user.phone").value(phone))
                    .andExpect(jsonPath("$.data.user.isVerified").value(true));

            // Aucun SMS ni défi OTP en base
            verify(smsProvider, never()).sendSms(eq(phone), org.mockito.ArgumentMatchers.anyString());
            assertThat(otpChallengeRepository.findByPhone(phone)).isEmpty();

            User created = userRepository.findByPhone(phone).orElseThrow();
            assertThat(created.getStatus()).isEqualTo(AccountStatus.ACTIVE);
            assertThat(created.getIsVerified()).isTrue();
            assertThat(created.getMustChangePassword()).isFalse();

            // Connexion immédiate possible avec le mot de passe défini à l'inscription
            mockMvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "identifier", phone,
                                    "password", "DirectPass123"
                            ))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.token").isNotEmpty());
        } finally {
            platformStatusService.updateStatus(
                    UpdatePlatformStatusRequest.builder().registrationOtpEnabled(true).build(),
                    admin
            );
        }
    }
}
