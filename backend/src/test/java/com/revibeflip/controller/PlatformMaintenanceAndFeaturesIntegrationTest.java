package com.revibeflip.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.UpdatePlatformSettingsRequest;
import com.revibeflip.dto.UpdatePlatformStatusRequest;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.*;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.repository.*;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.service.OrderAutoConfirmScheduler;
import com.revibeflip.sms.SmsProvider;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.*;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Tests d'intégration MockMvc pour US-46 : mode maintenance et interrupteurs de fonctionnalités.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class PlatformMaintenanceAndFeaturesIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JwtUtil jwtUtil;
    @Autowired private PasswordEncoder passwordEncoder;

    @Autowired private UserRepository userRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private DeliveryRepository deliveryRepository;
    @Autowired private ConversationRepository conversationRepository;
    @Autowired private ChatOfferRepository chatOfferRepository;
    @Autowired private PlatformSettingRepository platformSettingRepository;
    @Autowired private OrderAutoConfirmScheduler orderAutoConfirmScheduler;

    @MockitoBean private PaymentGateway paymentGateway;
    @MockitoBean private SmsProvider smsProvider;

    @Value("${revibeflip.jwt.secret:}")
    private String jwtSecret;

    private User adminUser;
    private User collabUser;
    private User sellerUser;
    private User buyerUser;
    private String adminToken;
    private String collabToken;
    private String sellerToken;
    private String buyerToken;
    private Category testCategory;

    @BeforeEach
    void setUp() throws Exception {
        adminUser = ensureUser("+221779946001", "Admin", "US46", Role.ROLE_ADMIN, Set.of());
        collabUser = ensureUser("+221779946002", "Collab", "US46", Role.ROLE_COLLABORATOR,
                Set.of(AdminPermission.DASHBOARD, AdminPermission.USERS, AdminPermission.PRODUCTS));
        sellerUser = ensureUser("+221779946003", "Vendeur", "US46", Role.ROLE_USER, Set.of());
        buyerUser = ensureUser("+221779946004", "Acheteur", "US46", Role.ROLE_USER, Set.of());

        adminToken = jwtUtil.generateToken(adminUser, adminUser.getId(), adminUser.getRole().name(), adminUser.getFullName());
        collabToken = jwtUtil.generateToken(collabUser, collabUser.getId(), collabUser.getRole().name(), collabUser.getFullName());
        sellerToken = jwtUtil.generateToken(sellerUser, sellerUser.getId(), sellerUser.getRole().name(), sellerUser.getFullName());
        buyerToken = jwtUtil.generateToken(buyerUser, buyerUser.getId(), buyerUser.getRole().name(), buyerUser.getFullName());

        testCategory = categoryRepository.findAll().stream().findFirst().orElseGet(() ->
                categoryRepository.save(Category.builder().name("Cat US46").slug("cat-us46").build()));

        // Remettre tous les interrupteurs à leur état nominal via l'endpoint admin si disponible
        resetAllFlagsToDefault();
    }

    @AfterEach
    void tearDown() throws Exception {
        resetAllFlagsToDefault();
    }

    private void resetAllFlagsToDefault() throws Exception {
        UpdatePlatformStatusRequest reset = UpdatePlatformStatusRequest.builder()
                .maintenanceMode(false)
                .maintenanceMessage("")
                .registrationEnabled(true)
                .registrationOtpEnabled(true)
                .paymentEnabled(true)
                .listingPublicationEnabled(true)
                .messagingEnabled(true)
                .build();
        mockMvc.perform(put("/api/admin/platform-status")
                .header("Authorization", "Bearer " + adminToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(reset)));
    }

    private User ensureUser(String phone, String firstName, String lastName, Role role, Set<AdminPermission> perms) {
        return userRepository.findByPhone(phone).orElseGet(() -> userRepository.save(User.builder()
                .phone(phone)
                .email(firstName.toLowerCase() + ".us46@revibeflip.test")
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

    private Product createProduct(User seller, ProductStatus status, String title) {
        return productRepository.save(Product.builder()
                .title(title)
                .description("Description test US-46")
                .price(new BigDecimal("10000"))
                .condition(ProductCondition.VERY_GOOD)
                .status(status)
                .seller(seller)
                .category(testCategory)
                .locationCity("Dakar")
                .viewCount(0)
                .build());
    }

    @Test
    @DisplayName("1. GET /api/content/status est public, sans cache et ne renvoie que les 6 champs attendus")
    void publicStatusEndpointReturnsOnlyExpectedFieldsWithNoStore() throws Exception {
        mockMvc.perform(get("/api/content/status"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.maintenanceMode").value(false))
                .andExpect(jsonPath("$.data.registrationEnabled").value(true))
                .andExpect(jsonPath("$.data.registrationOtpEnabled").value(true))
                .andExpect(jsonPath("$.data.paymentEnabled").value(true))
                .andExpect(jsonPath("$.data.listingPublicationEnabled").value(true))
                .andExpect(jsonPath("$.data.messagingEnabled").value(true))
                .andExpect(jsonPath("$.data.commissionRate").doesNotExist());
    }

    @Test
    @DisplayName("2. Mode maintenance actif : bloque anonyme, ROLE_USER et ROLE_COLLABORATOR en 503 avec CORS et Retry-After, laisse passer ROLE_ADMIN et exceptions")
    void maintenanceModeBlockingAndExceptions() throws Exception {
        String customMsg = "Maintenance planifiée jusqu'à 22h.";
        mockMvc.perform(put("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdatePlatformStatusRequest.builder()
                                .maintenanceMode(true)
                                .maintenanceMessage(customMsg)
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.maintenanceMode").value(true))
                .andExpect(jsonPath("$.data.maintenanceMessage").value(customMsg));

        // Anonyme -> 503 + CORS + Retry-After
        mockMvc.perform(get("/api/products")
                        .header("Origin", "http://localhost:5173"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(header().string("Retry-After", "60"))
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"))
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(customMsg))
                .andExpect(jsonPath("$.data.code").value("MAINTENANCE_MODE"));

        // ROLE_USER -> 503
        mockMvc.perform(get("/api/orders/my-orders")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("MAINTENANCE_MODE"));

        // ROLE_COLLABORATOR -> 503 (bloqué comme un utilisateur)
        mockMvc.perform(get("/api/admin/dashboard")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("MAINTENANCE_MODE"));

        // Contournements par chemin (barre finale, doubles barres, casse) -> bloqués (503)
        mockMvc.perform(get("/api/products/"))
                .andExpect(status().isServiceUnavailable());
        mockMvc.perform(get("/api//products"))
                .andExpect(status().isServiceUnavailable());
        mockMvc.perform(get("/API/Products")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isServiceUnavailable());

        // OPTIONS passe
        mockMvc.perform(options("/api/products")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk());

        // ROLE_ADMIN passe
        mockMvc.perform(get("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/products")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        // Exceptions publiques : /api/content/status, /actuator/health, login, refresh, ipn, transfer-ipn (jamais 503)
        mockMvc.perform(get("/api/content/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.maintenanceMode").value(true));

        mockMvc.perform(get("/actuator/health"))
                .andExpect(status().is(not(503)));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"+221779946001\",\"password\":\"TestPass123!\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().is(not(503)));

        mockMvc.perform(post("/api/payments/ipn")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().is(not(503)));

        mockMvc.perform(post("/api/payments/transfer-ipn")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().is(not(503)));

        // Jeton expiré sur route protégée -> 401 (pas 503)
        String expiredToken = buildExpiredToken(buyerUser.getPhone());
        mockMvc.perform(get("/api/orders/my-orders")
                        .header("Authorization", "Bearer " + expiredToken))
                .andExpect(status().isUnauthorized());

        // Réactivation immédiate sans redémarrage
        mockMvc.perform(put("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"maintenanceMode\":false}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/products"))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("3. Interrupteur REGISTRATION : bloque register, laisse login et autres fonctionnalités actifs")
    void registrationToggleBlocksOnlyRegistration() throws Exception {
        mockMvc.perform(put("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"registrationEnabled\":false}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"+221779946999\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("FEATURE_DISABLED"))
                .andExpect(jsonPath("$.data.feature").value("REGISTRATION"));

        // Login reste autorisé
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"+221779946004\",\"password\":\"TestPass123!\"}"))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("4. Interrupteur PAYMENT : bloque commande, initiation paiement, panier checkout et acceptation d'offre ; laisse IPN, vérification et confirmation réception actifs")
    void paymentToggleBlocksNewPaymentsAndPreservesInFlightFlows() throws Exception {
        Product prod = createProduct(sellerUser, ProductStatus.ACTIVE, "Veste Paiement US46");
        Conversation conv = conversationRepository.save(Conversation.builder()
                .buyer(buyerUser)
                .seller(sellerUser)
                .product(prod)
                .build());
        ChatOffer offer = chatOfferRepository.save(ChatOffer.builder()
                .conversation(conv)
                .product(prod)
                .seller(sellerUser)
                .buyer(buyerUser)
                .initialPrice(new BigDecimal("10000"))
                .agreedPrice(new BigDecimal("8000"))
                .deliveryMode(DeliveryMode.DIRECT_HANDOVER)
                .deliveryFee(BigDecimal.ZERO)
                .validationFee(new BigDecimal("80"))
                .totalAmount(new BigDecimal("8080"))
                .status(OfferStatus.OFFER_SENT)
                .expiresAt(LocalDateTime.now().plusHours(24))
                .build());

        mockMvc.perform(put("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"paymentEnabled\":false}"))
                .andExpect(status().isOk());

        // Création commande bloquée
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"productId\":" + prod.getId() + ",\"deliveryMode\":\"DIRECT_HANDOVER\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("FEATURE_DISABLED"))
                .andExpect(jsonPath("$.data.feature").value("PAYMENT"));

        // Initiation paiement bloquée
        mockMvc.perform(post("/api/payments/initiate")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"orderId\":999999,\"paymentMethod\":\"WAVE\",\"phoneNumber\":\"771234567\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("FEATURE_DISABLED"))
                .andExpect(jsonPath("$.data.feature").value("PAYMENT"));

        // Checkout panier bloqué
        mockMvc.perform(post("/api/cart/checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deliveryMode\":\"DIRECT_HANDOVER\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("FEATURE_DISABLED"))
                .andExpect(jsonPath("$.data.feature").value("PAYMENT"));

        // Acceptation d'offre chat bloquée par PAYMENT
        mockMvc.perform(post("/api/chat-offers/" + offer.getId() + "/accept")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("FEATURE_DISABLED"))
                .andExpect(jsonPath("$.data.feature").value("PAYMENT"));

        // IPN, vérification paiement et confirmation réception ne renvoient PAS 503
        mockMvc.perform(post("/api/payments/ipn")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().is(not(503)));
        mockMvc.perform(get("/api/payments/order/999999/verify")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().is(not(503)));
        mockMvc.perform(post("/api/orders/999999/confirm-receipt")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().is(not(503)));
    }

    @Test
    @DisplayName("5. Interrupteur LISTING_PUBLICATION : bloque publication et passage brouillon->actif, autorise brouillon")
    void listingPublicationToggleBlocksActivationButAllowsDraft() throws Exception {
        mockMvc.perform(put("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"listingPublicationEnabled\":false}"))
                .andExpect(status().isOk());

        // Publication directe via /api/products bloquée
        mockMvc.perform(post("/api/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Chemise US46\",\"description\":\"Belle chemise\",\"price\":12000,\"condition\":\"VERY_GOOD\",\"categoryId\":" + testCategory.getId() + "}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("FEATURE_DISABLED"))
                .andExpect(jsonPath("$.data.feature").value("LISTING_PUBLICATION"));

        // Création brouillon via /api/seller/products autorisée
        String draftPayload = "{\"title\":\"Brouillon US46\",\"description\":\"Description brouillon assez longue\",\"price\":12000,\"condition\":\"VERY_GOOD\",\"categoryId\":" + testCategory.getId() + ",\"isDraft\":true}";
        String draftResp = mockMvc.perform(post("/api/seller/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(draftPayload))
                .andExpect(status().is(anyOf(is(200), is(201))))
                .andReturn().getResponse().getContentAsString();
        Long draftId = objectMapper.readTree(draftResp).path("data").path("id").asLong();
        assertTrue(draftId > 0);

        // Passage brouillon -> ACTIVE bloqué
        mockMvc.perform(put("/api/seller/products/" + draftId + "/status")
                        .param("status", "ACTIVE")
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("FEATURE_DISABLED"))
                .andExpect(jsonPath("$.data.feature").value("LISTING_PUBLICATION"));
    }

    @Test
    @DisplayName("6. Interrupteur MESSAGING : bloque envoi/création/offre, autorise lecture, marquage lu et signalement")
    void messagingToggleBlocksWritesAndAllowsReadsAndReports() throws Exception {
        Product prod = createProduct(sellerUser, ProductStatus.ACTIVE, "Sac Messagerie US46");
        Conversation conv = conversationRepository.save(Conversation.builder()
                .buyer(buyerUser)
                .seller(sellerUser)
                .product(prod)
                .build());

        mockMvc.perform(put("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"messagingEnabled\":false}"))
                .andExpect(status().isOk());

        // Envoi message bloqué
        mockMvc.perform(post("/api/messages/send")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"conversationId\":" + conv.getId() + ",\"content\":\"Bonjour\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("FEATURE_DISABLED"))
                .andExpect(jsonPath("$.data.feature").value("MESSAGING"));

        // Création conversation bloquée
        mockMvc.perform(post("/api/messages/conversations")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"productId\":" + prod.getId() + ",\"initialMessage\":\"Dispo ?\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("FEATURE_DISABLED"))
                .andExpect(jsonPath("$.data.feature").value("MESSAGING"));

        // Discuter depuis panier bloqué
        mockMvc.perform(post("/api/cart/discuss")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("FEATURE_DISABLED"))
                .andExpect(jsonPath("$.data.feature").value("MESSAGING"));

        // Création offre bloquée
        mockMvc.perform(post("/api/chat-offers")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"conversationId\":" + conv.getId() + ",\"productId\":" + prod.getId() + ",\"agreedPrice\":8500,\"deliveryMode\":\"DIRECT_HANDOVER\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.code").value("FEATURE_DISABLED"))
                .andExpect(jsonPath("$.data.feature").value("MESSAGING"));

        // Lecture, marquage lu et signalement restent autorisés
        mockMvc.perform(get("/api/messages/conversations")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/messages/conversations/" + conv.getId())
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/messages/conversations/" + conv.getId() + "/read")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/reports")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetType\":\"PRODUCT\",\"targetId\":" + prod.getId() + ",\"reason\":\"Contenu suspect\"}"))
                .andExpect(status().is(not(503)));
    }

    @Test
    @DisplayName("7. Sécurité admin, validation HTML/longueur, et isolation de PUT /api/admin/settings")
    void adminSecurityValidationAndSettingsIsolation() throws Exception {
        // ROLE_USER et ROLE_COLLABORATOR -> 403 sur /api/admin/platform-status
        mockMvc.perform(get("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + collabToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"maintenanceMode\":true}"))
                .andExpect(status().isForbidden());

        // HTML rejeté (400)
        mockMvc.perform(put("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"maintenanceMode\":true,\"maintenanceMessage\":\"<script>alert(1)</script>\"}"))
                .andExpect(status().isBadRequest());

        // Message > 500 caractères rejeté (400)
        String tooLong = "A".repeat(501);
        mockMvc.perform(put("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdatePlatformStatusRequest.builder()
                                .maintenanceMode(true)
                                .maintenanceMessage(tooLong)
                                .build())))
                .andExpect(status().isBadRequest());

        // Message par défaut si maintenance activée sans texte + interrupteur payment=false
        mockMvc.perform(put("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"maintenanceMode\":true,\"maintenanceMessage\":\"\",\"paymentEnabled\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.maintenanceMode").value(true))
                .andExpect(jsonPath("$.data.maintenanceMessage", not(blankOrNullString())))
                .andExpect(jsonPath("$.data.paymentEnabled").value(false));

        // PUT /api/admin/settings ne modifie PAS les interrupteurs ni le mode maintenance
        UpdatePlatformSettingsRequest settingsReq = UpdatePlatformSettingsRequest.builder()
                .commissionRate(new BigDecimal("20.0"))
                .validationFeeRate(new BigDecimal("1.0"))
                .platformName("ReVibe FliP")
                .supportEmail("contact@revibeflip.com")
                .supportPhone("+221 77 123 45 67")
                .currency("FCFA")
                .offerValidityHours(24)
                .reservationDurationHours(24)
                .build();
        mockMvc.perform(put("/api/admin/settings")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(settingsReq)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/content/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.maintenanceMode").value(true))
                .andExpect(jsonPath("$.data.paymentEnabled").value(false));
    }

    @Test
    @DisplayName("8. OrderAutoConfirmScheduler : passe ignorée lorsque le mode maintenance est actif")
    void autoConfirmSchedulerSkippedDuringMaintenance() throws Exception {
        Product prod = createProduct(sellerUser, ProductStatus.SOLD, "Article Scheduler US46");
        Order order = orderRepository.save(Order.builder()
                .orderNumber("ORD-US46-SCHED-" + System.nanoTime())
                .buyer(buyerUser)
                .seller(sellerUser)
                .product(prod)
                .itemPrice(new BigDecimal("10000"))
                .validationFee(new BigDecimal("100"))
                .deliveryFee(BigDecimal.ZERO)
                .totalAmount(new BigDecimal("10100"))
                .platformCommission(new BigDecimal("2000"))
                .sellerPayout(new BigDecimal("8000"))
                .status(OrderStatus.DELIVERED)
                .deliveryMode(DeliveryMode.DIRECT_HANDOVER)
                .build());
        deliveryRepository.save(Delivery.builder()
                .order(order)
                .mode(DeliveryMode.DIRECT_HANDOVER)
                .trackingNumber("TRK-US46-" + System.nanoTime())
                .status(DeliveryStatus.DELIVERED)
                .deliveredAt(LocalDateTime.now().minusDays(15))
                .build());

        mockMvc.perform(put("/api/admin/platform-status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"maintenanceMode\":true,\"maintenanceMessage\":\"Maintenance en cours\"}"))
                .andExpect(status().isOk());

        orderAutoConfirmScheduler.autoConfirmDeliveredOrders();

        Order reloaded = orderRepository.findById(order.getId()).orElseThrow();
        assertEquals(OrderStatus.DELIVERED, reloaded.getStatus(), "La commande ne doit pas être auto-confirmée en mode maintenance");
    }

    private String buildExpiredToken(String subject) {
        String effectiveSecret = (jwtSecret != null && jwtSecret.length() >= 32)
                ? jwtSecret
                : "dev-only-fallback-secret-key-at-least-32-chars-long-revibeflip";
        return Jwts.builder()
                .subject(subject)
                .issuedAt(new Date(System.currentTimeMillis() - 3_600_000L))
                .expiration(new Date(System.currentTimeMillis() - 60_000L))
                .signWith(Keys.hmacShaKeyFor(effectiveSecret.getBytes(StandardCharsets.UTF_8)))
                .compact();
    }
}
