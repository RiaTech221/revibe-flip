package com.revibeflip.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.UpdateMessageRetentionRequest;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.*;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.repository.*;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.service.MessageRetentionScheduler;
import com.revibeflip.sms.SmsProvider;
import org.junit.jupiter.api.AfterEach;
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

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Tests d'intégration MockMvc pour US-57 : suppression automatique des anciens messages.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class MessageRetentionIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JwtUtil jwtUtil;
    @Autowired private PasswordEncoder passwordEncoder;

    @Autowired private UserRepository userRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private ConversationRepository conversationRepository;
    @Autowired private MessageRepository messageRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private ReportRepository reportRepository;
    @Autowired private AdminActionLogRepository adminActionLogRepository;
    @Autowired private MessageRetentionScheduler messageRetentionScheduler;

    @MockitoBean private PaymentGateway paymentGateway;
    @MockitoBean private SmsProvider smsProvider;

    private User adminUser;
    private User collabUser;
    private User buyerUser;
    private User sellerUser;
    private User buyerOrderProtected;
    private User buyerReportProtected;
    private String adminToken;
    private String collabToken;
    private String buyerToken;
    private Category category;

    @BeforeEach
    void setUp() throws Exception {
        adminUser = ensureUser("+221779957001", "Admin", "US57", Role.ROLE_ADMIN, Set.of());
        collabUser = ensureUser("+221779957002", "Collab", "US57", Role.ROLE_COLLABORATOR,
                Set.of(AdminPermission.DASHBOARD, AdminPermission.REPORTS));
        buyerUser = ensureUser("+221779957003", "Buyer", "US57", Role.ROLE_USER, Set.of());
        sellerUser = ensureUser("+221779957004", "Seller", "US57", Role.ROLE_USER, Set.of());
        buyerOrderProtected = ensureUser("+221779957005", "BuyerOrder", "US57", Role.ROLE_USER, Set.of());
        buyerReportProtected = ensureUser("+221779957006", "BuyerReport", "US57", Role.ROLE_USER, Set.of());

        adminToken = jwtUtil.generateToken(adminUser, adminUser.getId(), adminUser.getRole().name(), adminUser.getFullName());
        collabToken = jwtUtil.generateToken(collabUser, collabUser.getId(), collabUser.getRole().name(), collabUser.getFullName());
        buyerToken = jwtUtil.generateToken(buyerUser, buyerUser.getId(), buyerUser.getRole().name(), buyerUser.getFullName());

        category = categoryRepository.findAll().stream().findFirst().orElseGet(() ->
                categoryRepository.save(Category.builder().name("Cat US57").slug("cat-us57").build()));

        resetRetentionConfig();
    }

    @AfterEach
    void tearDown() throws Exception {
        resetRetentionConfig();
    }

    private void resetRetentionConfig() throws Exception {
        mockMvc.perform(put("/api/admin/message-retention")
                .header("Authorization", "Bearer " + adminToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(UpdateMessageRetentionRequest.builder()
                        .enabled(false)
                        .retentionDays(90)
                        .build())));
    }

    private User ensureUser(String phone, String firstName, String lastName, Role role, Set<AdminPermission> perms) {
        return userRepository.findByPhone(phone).orElseGet(() -> userRepository.save(User.builder()
                .phone(phone)
                .email(firstName.toLowerCase() + ".us57@revibeflip.test")
                .firstName(firstName)
                .lastName(lastName)
                .password(passwordEncoder.encode("TestPass123!"))
                .role(role)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .isSuspended(false)
                .city("Dakar")
                .adminPermissions(new HashSet<>(perms))
                .build()));
    }

    private Product createProduct(User seller, String title) {
        return productRepository.save(Product.builder()
                .title(title)
                .description("Description test US-57")
                .price(new BigDecimal("10000"))
                .condition(ProductCondition.VERY_GOOD)
                .status(ProductStatus.ACTIVE)
                .seller(seller)
                .category(category)
                .locationCity("Dakar")
                .viewCount(0)
                .build());
    }

    @Test
    @DisplayName("1. Accès réservé ROLE_ADMIN (403 pour ROLE_USER et ROLE_COLLABORATOR) et validation durée minimale (7j)")
    void accessControlAndDurationValidation() throws Exception {
        // Par défaut désactivé, minDays = 7
        mockMvc.perform(get("/api/admin/message-retention")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled").value(false))
                .andExpect(jsonPath("$.data.retentionDays").value(90))
                .andExpect(jsonPath("$.data.minDays").value(7));

        // 403 pour ROLE_USER et ROLE_COLLABORATOR
        mockMvc.perform(get("/api/admin/message-retention")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/message-retention")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/admin/message-retention")
                        .header("Authorization", "Bearer " + collabToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":true,\"retentionDays\":60}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/message-retention/preview?days=60")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());

        // Validation minimum (< 7 jours rejeté en 400)
        mockMvc.perform(put("/api/admin/message-retention")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":true,\"retentionDays\":3}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/admin/message-retention/preview?days=2")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("2. Aperçu, purge quotidienne, protection commandes en cours & signalements PENDING, journalisation sans contenu et statut public")
    void previewPurgeProtectionAuditAndPublicStatus() throws Exception {
        String secretMessageContent = "CONTENU_CONFIDENTIEL_US57_NE_PAS_LOGGER";

        // 1) Conversation normale (ancienne + récente)
        Product prodNormal = createProduct(sellerUser, "Article Normal US57");
        Conversation convNormal = conversationRepository.save(Conversation.builder()
                .buyer(buyerUser)
                .seller(sellerUser)
                .product(prodNormal)
                .build());
        Message oldNormalMsg = messageRepository.save(Message.builder()
                .conversation(convNormal)
                .sender(buyerUser)
                .content(secretMessageContent)
                .sentAt(LocalDateTime.now().minusDays(75))
                .build());
        Message recentNormalMsg = messageRepository.save(Message.builder()
                .conversation(convNormal)
                .sender(sellerUser)
                .content("Message récent conservé")
                .sentAt(LocalDateTime.now().minusDays(10))
                .build());

        // 2) Conversation protégée par une commande en cours (PAID_ESCROW_LOCKED)
        Product prodActiveOrder = createProduct(sellerUser, "Article Commande Active US57");
        Conversation convOrderProtected = conversationRepository.save(Conversation.builder()
                .buyer(buyerOrderProtected)
                .seller(sellerUser)
                .product(prodActiveOrder)
                .build());
        Message oldOrderProtectedMsg = messageRepository.save(Message.builder()
                .conversation(convOrderProtected)
                .sender(buyerOrderProtected)
                .content("Message ancien commande en cours")
                .sentAt(LocalDateTime.now().minusDays(80))
                .build());
        orderRepository.save(Order.builder()
                .orderNumber("ORD-US57-ACTIVE-" + System.nanoTime())
                .buyer(buyerOrderProtected)
                .seller(sellerUser)
                .product(prodActiveOrder)
                .itemPrice(new BigDecimal("10000"))
                .validationFee(new BigDecimal("100"))
                .deliveryFee(BigDecimal.ZERO)
                .totalAmount(new BigDecimal("10100"))
                .platformCommission(new BigDecimal("2000"))
                .sellerPayout(new BigDecimal("8000"))
                .status(OrderStatus.PAID_ESCROW_LOCKED)
                .deliveryMode(DeliveryMode.DIRECT_HANDOVER)
                .build());

        // 3) Conversation protégée par un signalement non traité (PENDING)
        Product prodPendingReport = createProduct(sellerUser, "Article Signalement US57");
        Conversation convReportProtected = conversationRepository.save(Conversation.builder()
                .buyer(buyerReportProtected)
                .seller(sellerUser)
                .product(prodPendingReport)
                .build());
        Message oldReportProtectedMsg = messageRepository.save(Message.builder()
                .conversation(convReportProtected)
                .sender(buyerReportProtected)
                .content("Message ancien signalement PENDING")
                .sentAt(LocalDateTime.now().minusDays(85))
                .build());
        reportRepository.save(Report.builder()
                .reporter(buyerReportProtected)
                .reportedProduct(prodPendingReport)
                .reason(ReportReason.SCAM)
                .status(ReportStatus.PENDING)
                .build());

        // Quand désactivé : la tâche ne supprime rien
        messageRetentionScheduler.runDailyPurge();
        assertTrue(messageRepository.existsById(oldNormalMsg.getId()));

        // Aperçu pour 60 jours : au moins oldNormalMsg éligible, les 2 conversations protégées exclues
        mockMvc.perform(get("/api/admin/message-retention/preview?days=60")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.retentionDays").value(60))
                .andExpect(jsonPath("$.data.eligibleMessageCount").value(1))
                .andExpect(jsonPath("$.data.protectedConversationCount").value(2));

        // Activation à 90 jours : le message de 75 jours n'est pas encore supprimé
        mockMvc.perform(put("/api/admin/message-retention")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":true,\"retentionDays\":90}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled").value(true))
                .andExpect(jsonPath("$.data.retentionDays").value(90));

        messageRetentionScheduler.runDailyPurge();
        assertTrue(messageRepository.existsById(oldNormalMsg.getId()), "Le message de 75 jours doit rester sous règle 90 jours");

        // Réduction à 60 jours -> reflétée immédiatement dans GET /api/content/status (Web + Mobile)
        mockMvc.perform(put("/api/admin/message-retention")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":true,\"retentionDays\":60}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled").value(true))
                .andExpect(jsonPath("$.data.retentionDays").value(60));

        mockMvc.perform(get("/api/content/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.messageRetentionEnabled").value(true))
                .andExpect(jsonPath("$.data.messageRetentionDays").value(60));

        // Exécution de la purge quotidienne
        messageRetentionScheduler.runDailyPurge();

        // Vérification : ancien message normal supprimé, récent conservé, messages protégés conservés
        assertFalse(messageRepository.existsById(oldNormalMsg.getId()), "Ancien message non protégé doit être supprimé");
        assertTrue(messageRepository.existsById(recentNormalMsg.getId()), "Message récent doit être conservé");
        assertTrue(messageRepository.existsById(oldOrderProtectedMsg.getId()), "Message de commande en cours doit être protégé");
        assertTrue(messageRepository.existsById(oldReportProtectedMsg.getId()), "Message de signalement PENDING doit être protégé");

        // Vérification de la mise à jour de la conversation et des statistiques de dernière purge
        Conversation updatedConv = conversationRepository.findById(convNormal.getId()).orElseThrow();
        assertEquals("Message récent conservé", updatedConv.getLastMessagePreview());

        mockMvc.perform(get("/api/admin/message-retention")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.lastPurgeDeletedCount").value(1));

        // Vérification journalisation (AdminActionLog) SANS le contenu des messages
        List<AdminActionLog> logs = adminActionLogRepository.findAll();
        boolean hasUpdateLog = logs.stream().anyMatch(l -> "MESSAGE_RETENTION_UPDATE".equals(l.getActionType()));
        boolean hasPurgeLog = logs.stream().anyMatch(l -> "MESSAGE_RETENTION_PURGE".equals(l.getActionType()));
        boolean leakedContent = logs.stream().anyMatch(l -> l.getDetails() != null && l.getDetails().contains(secretMessageContent));

        assertTrue(hasUpdateLog, "Le changement de réglage doit être journalisé");
        assertTrue(hasPurgeLog, "L'exécution de la purge doit être journalisée");
        assertFalse(leakedContent, "Le contenu des messages ne doit jamais apparaître dans les journaux");
    }
}
