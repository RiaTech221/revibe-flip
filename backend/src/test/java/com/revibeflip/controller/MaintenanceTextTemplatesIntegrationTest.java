package com.revibeflip.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.FaqItemRequest;
import com.revibeflip.dto.RegisterRequest;
import com.revibeflip.dto.TextTemplateDtos.UpdateAppTextTemplateRequest;
import com.revibeflip.entity.FaqItem;
import com.revibeflip.entity.Notification;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.AccountStatus;
import com.revibeflip.entity.enums.AdminPermission;
import com.revibeflip.entity.enums.NotificationType;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.repository.AdminActionLogRepository;
import com.revibeflip.repository.AppTextTemplateRepository;
import com.revibeflip.repository.AppTextTemplateVersionRepository;
import com.revibeflip.repository.FaqItemRepository;
import com.revibeflip.repository.FaqItemVersionRepository;
import com.revibeflip.repository.NotificationRepository;
import com.revibeflip.repository.RateLimitEntryRepository;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.service.AppTextTemplateService;
import com.revibeflip.service.NotificationService;
import com.revibeflip.sms.SmsProvider;
import com.revibeflip.support.TestPhoneGenerator;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class MaintenanceTextTemplatesIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private NotificationRepository notificationRepository;
    @Autowired private FaqItemRepository faqItemRepository;
    @Autowired private FaqItemVersionRepository faqItemVersionRepository;
    @Autowired private AppTextTemplateRepository appTextTemplateRepository;
    @Autowired private AppTextTemplateVersionRepository appTextTemplateVersionRepository;
    @Autowired private AdminActionLogRepository adminActionLogRepository;
    @Autowired private RateLimitEntryRepository rateLimitEntryRepository;
    @Autowired private AppTextTemplateService appTextTemplateService;
    @Autowired private NotificationService notificationService;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;

    @MockitoBean private SmsProvider smsProvider;
    @MockitoBean private PaymentGateway paymentGateway;

    private String adminToken;
    private String collabToken;
    private String userToken;
    private User regularUser;

    @BeforeEach
    void setUp() {
        rateLimitEntryRepository.deleteAll();
        appTextTemplateVersionRepository.deleteAll();
        appTextTemplateRepository.deleteAll();
        faqItemVersionRepository.deleteAll();
        appTextTemplateService.evictCache();

        User admin = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .firstName("Mainteneur")
                .lastName("Textes")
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

        regularUser = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22176"))
                .firstName("Awa")
                .lastName("Diop")
                .password(passwordEncoder.encode("Passer123!"))
                .role(Role.ROLE_USER)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .build());
        userToken = jwtUtil.generateToken(regularUser, regularUser.getId(), regularUser.getRole().name(), regularUser.getFullName());
    }

    @AfterEach
    void tearDown() {
        rateLimitEntryRepository.deleteAll();
    }

    @Test
    @DisplayName("Accès réservé au Mainteneur (ADMIN) pour les modèles et FAQ de maintenance")
    void nonMaintainerGets403OnTemplatesEndpoints() throws Exception {
        mockMvc.perform(get("/api/admin/maintenance/templates")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/admin/maintenance/templates/otp.sms.register")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"Test {code}\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/maintenance/faq")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Ouverture des modèles : OTP SMS, Notifications et Pages d'aide (FAQ, Contact) sont disponibles")
    void listTemplatesIncludesOtpSmsNotificationsAndHelpPages() throws Exception {
        mockMvc.perform(get("/api/admin/maintenance/templates")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].category", hasItem("OTP_SMS")))
                .andExpect(jsonPath("$.data[*].category", hasItem("NOTIFICATION")))
                .andExpect(jsonPath("$.data[*].category", hasItem("HELP_PAGE")))
                .andExpect(jsonPath("$.data[*].templateKey", hasItem("otp.sms.register")))
                .andExpect(jsonPath("$.data[*].templateKey", hasItem("notif.order.created")))
                .andExpect(jsonPath("$.data[*].templateKey", hasItem("help.faq.hero")))
                .andExpect(jsonPath("$.data[*].templateKey", hasItem("help.contact.hero")));
    }

    @Test
    @DisplayName("OTP SMS : validation {code}, prise en compte immédiate à l'enregistrement et retour à la version précédente")
    void editOtpSmsTemplateTakesEffectImmediatelyAndSupportsRollback() throws Exception {
        // Refus si {code} manque dans un SMS OTP
        UpdateAppTextTemplateRequest invalidReq = UpdateAppTextTemplateRequest.builder()
                .body("Message sans placeholder")
                .build();
        mockMvc.perform(put("/api/admin/maintenance/templates/otp.sms.register")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("{code}")));

        // Modification valide -> v2 immédiatement utilisée
        UpdateAppTextTemplateRequest updateReq = UpdateAppTextTemplateRequest.builder()
                .body("ReVibe FliP : saisissez le code {code} (valide {ttlMinutes} min).")
                .changeSummary("Texte SMS simplifié")
                .build();

        mockMvc.perform(put("/api/admin/maintenance/templates/otp.sms.register")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.currentVersion").value(2));

        String regPhone1 = TestPhoneGenerator.nextPhone("+22177");
        RegisterRequest reg1 = new RegisterRequest();
        reg1.setPhone(regPhone1);
        reg1.setPassword("Passer123!");
        reg1.setFirstName("Fatou");
        reg1.setLastName("Sarr");

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reg1)))
                .andExpect(status().isOk());

        ArgumentCaptor<String> smsCaptor1 = ArgumentCaptor.forClass(String.class);
        verify(smsProvider, atLeastOnce()).sendSms(eq(regPhone1), smsCaptor1.capture());
        assertThat(smsCaptor1.getValue()).startsWith("ReVibe FliP : saisissez le code ");
        assertThat(smsCaptor1.getValue()).endsWith("(valide 10 min).");

        // Historique des versions (v2 puis v1)
        mockMvc.perform(get("/api/admin/maintenance/templates/otp.sms.register/versions")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].versionNumber").value(2))
                .andExpect(jsonPath("$.data[1].versionNumber").value(1));

        // Retour à la version 1 -> crée v3 avec le texte initial et l'applique immédiatement
        mockMvc.perform(post("/api/admin/maintenance/templates/otp.sms.register/versions/1/restore")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.currentVersion").value(3))
                .andExpect(jsonPath("$.data.body").value("Votre code de vérification ReVibe FliP est : {code}. Valable {ttlMinutes} minutes."));

        String regPhone2 = TestPhoneGenerator.nextPhone("+22177");
        RegisterRequest reg2 = new RegisterRequest();
        reg2.setPhone(regPhone2);
        reg2.setPassword("Passer123!");
        reg2.setFirstName("Moussa");
        reg2.setLastName("Ndiaye");

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reg2)))
                .andExpect(status().isOk());

        ArgumentCaptor<String> smsCaptor2 = ArgumentCaptor.forClass(String.class);
        verify(smsProvider, atLeastOnce()).sendSms(eq(regPhone2), smsCaptor2.capture());
        assertThat(smsCaptor2.getValue()).startsWith("Votre code de vérification ReVibe FliP est : ");

        assertThat(adminActionLogRepository.findTop20ByOrderByCreatedAtDesc())
                .anyMatch(l -> "MAINTENANCE_TEXT_TEMPLATE_UPDATE".equals(l.getActionType()))
                .anyMatch(l -> "MAINTENANCE_TEXT_TEMPLATE_RESTORE".equals(l.getActionType()));
    }

    @Test
    @DisplayName("Notifications : modification immédiate et retour à la version précédente")
    void editNotificationTemplateTakesEffectImmediatelyAndSupportsRollback() throws Exception {
        UpdateAppTextTemplateRequest updateReq = UpdateAppTextTemplateRequest.builder()
                .title("Commande reçue pour {productTitle}")
                .body("Bonjour vendeur, {buyerName} souhaite acheter {productTitle} ({orderNumber}).")
                .changeSummary("Ajout du numéro de commande")
                .build();

        mockMvc.perform(put("/api/admin/maintenance/templates/notif.order.created")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.currentVersion").value(2));

        Notification n1 = notificationService.createTemplatedNotification(
                regularUser,
                "notif.order.created",
                Map.of("buyerName", "Koffi", "productTitle", "Veste Denim", "orderNumber", "RF-2026-999"),
                "Fallback",
                "Fallback",
                NotificationType.ORDER_CREATED,
                "/orders/1"
        );
        assertThat(n1.getTitle()).isEqualTo("Commande reçue pour Veste Denim");
        assertThat(n1.getMessage()).isEqualTo("Bonjour vendeur, Koffi souhaite acheter Veste Denim (RF-2026-999).");

        // Retour à la version 1
        mockMvc.perform(post("/api/admin/maintenance/templates/notif.order.created/versions/1/restore")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.currentVersion").value(3));

        Notification n2 = notificationService.createTemplatedNotification(
                regularUser,
                "notif.order.created",
                Map.of("buyerName", "Koffi", "productTitle", "Veste Denim", "orderNumber", "RF-2026-999"),
                "Fallback",
                "Fallback",
                NotificationType.ORDER_CREATED,
                "/orders/1"
        );
        assertThat(n2.getTitle()).isEqualTo("Nouvelle intention d'achat !");
        assertThat(n2.getMessage()).isEqualTo("Koffi a initié une commande pour votre article : Veste Denim");

        List<Notification> saved = notificationRepository.findByUserIdOrderByCreatedAtDesc(regularUser.getId());
        assertThat(saved).hasSizeGreaterThanOrEqualTo(2);
    }

    @Test
    @DisplayName("Pages d'aide (FAQ & Contact) : modification immédiate sur les endpoints publics et retour arrière")
    void editHelpTextsAndFaqTakesEffectImmediatelyAndSupportsRollback() throws Exception {
        // 1. Modifier les textes des pages d'aide (FAQ et Contact)
        UpdateAppTextTemplateRequest faqHeroUpdate = UpdateAppTextTemplateRequest.builder()
                .title("Centre d'aide ReVibe FliP")
                .body("Toutes vos réponses sur les achats et ventes à Dakar.")
                .build();

        mockMvc.perform(put("/api/admin/maintenance/templates/help.faq.hero")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(faqHeroUpdate)))
                .andExpect(status().isOk());

        UpdateAppTextTemplateRequest contactHeroUpdate = UpdateAppTextTemplateRequest.builder()
                .title("Contacter le support Dakar")
                .body("Réponse garantie sous 24h ouvrées.")
                .build();

        mockMvc.perform(put("/api/admin/maintenance/templates/help.contact.hero")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(contactHeroUpdate)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/content/help-texts"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.data['help.faq.hero'].title").value("Centre d'aide ReVibe FliP"))
                .andExpect(jsonPath("$.data['help.faq.hero'].body").value("Toutes vos réponses sur les achats et ventes à Dakar."))
                .andExpect(jsonPath("$.data['help.contact.hero'].title").value("Contacter le support Dakar"));

        // Restaurer la version 1 de help.faq.hero
        mockMvc.perform(post("/api/admin/maintenance/templates/help.faq.hero/versions/1/restore")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/content/help-texts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data['help.faq.hero'].title").value("Foire Aux Questions (FAQ)"));

        // 2. Modifier une question FAQ depuis Maintenance et restaurer sa version précédente
        FaqItem faq = faqItemRepository.findAllByOrderBySortOrderAscIdAsc().stream().findFirst().orElseThrow();
        String originalQuestion = faq.getQuestion();
        String originalAnswer = faq.getAnswer();

        FaqItemRequest faqUpdate = FaqItemRequest.builder()
                .question("Question corrigée sans redéploiement")
                .answer("Réponse corrigée immédiatement visible.")
                .category(faq.getCategory())
                .sortOrder(faq.getSortOrder())
                .isPublished(true)
                .build();

        mockMvc.perform(put("/api/admin/maintenance/faq/" + faq.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(faqUpdate)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.question").value("Question corrigée sans redéploiement"));

        mockMvc.perform(get("/api/faq"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].question", hasItem("Question corrigée sans redéploiement")));

        // Vérifier l'historique et revenir à la version 1
        mockMvc.perform(get("/api/admin/maintenance/faq/" + faq.getId() + "/versions")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].versionNumber").value(2))
                .andExpect(jsonPath("$.data[1].versionNumber").value(1));

        mockMvc.perform(post("/api/admin/maintenance/faq/" + faq.getId() + "/versions/1/restore")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.question").value(originalQuestion))
                .andExpect(jsonPath("$.data.answer").value(originalAnswer));

        mockMvc.perform(get("/api/faq"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].question", hasItem(originalQuestion)));
    }
}
