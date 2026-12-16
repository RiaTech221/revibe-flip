package com.revibeflip.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.ContactUnlockDtos.InitiateContactUnlockRequest;
import com.revibeflip.dto.PayTechIpnPayload;
import com.revibeflip.dto.SendMessageRequest;
import com.revibeflip.dto.StartConversationRequest;
import com.revibeflip.entity.Category;
import com.revibeflip.entity.Country;
import com.revibeflip.entity.Product;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.AccountStatus;
import com.revibeflip.entity.enums.PaymentMethod;
import com.revibeflip.entity.enums.ProductCondition;
import com.revibeflip.entity.enums.ProductStatus;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.payment.PayTechGateway;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.repository.CategoryRepository;
import com.revibeflip.repository.ContactMaskingEventRepository;
import com.revibeflip.repository.CountryRepository;
import com.revibeflip.repository.ProductRepository;
import com.revibeflip.repository.RateLimitEntryRepository;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.service.PlatformStatusService;
import com.revibeflip.support.TestPhoneGenerator;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class ContactUnlockAndBotIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private CountryRepository countryRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private ContactMaskingEventRepository maskingEventRepository;
    @Autowired private RateLimitEntryRepository rateLimitEntryRepository;
    @Autowired private PlatformStatusService platformStatusService;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;

    @MockBean
    private PaymentGateway paymentGateway;

    private User buyer;
    private User seller;
    private Product product;
    private String buyerToken;
    private String sellerToken;
    private String adminToken;

    @BeforeEach
    void setUp() {
        rateLimitEntryRepository.deleteAll();
        maskingEventRepository.deleteAll();
        platformStatusService.evictCache();

        Country senegal = countryRepository.findByCode("SN").orElseGet(() ->
                countryRepository.save(Country.builder().code("SN").name("Sénégal").phoneCode("+221").currency("FCFA").flagEmoji("🇸🇳").build()));

        Category cat = categoryRepository.findAll().stream().findFirst().orElseGet(() ->
                categoryRepository.save(Category.builder().name("Vêtements").slug("vetements-test-" + System.nanoTime()).active(true).build()));

        buyer = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .firstName("Moussa")
                .lastName("Acheteur")
                .password(passwordEncoder.encode("Passer123!"))
                .role(Role.ROLE_USER)
                .country(senegal)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .build());
        buyerToken = jwtUtil.generateToken(buyer, buyer.getId(), buyer.getRole().name(), buyer.getFullName());

        seller = userRepository.save(User.builder()
                .phone("+221779988776")
                .firstName("Fatou")
                .lastName("Vendeuse")
                .password(passwordEncoder.encode("Passer123!"))
                .role(Role.ROLE_USER)
                .country(senegal)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .build());
        sellerToken = jwtUtil.generateToken(seller, seller.getId(), seller.getRole().name(), seller.getFullName());

        User admin = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22178"))
                .firstName("Mainteneur")
                .lastName("Bot")
                .password(passwordEncoder.encode("Admin1234!"))
                .role(Role.ROLE_ADMIN)
                .country(senegal)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .build());
        adminToken = jwtUtil.generateToken(admin, admin.getId(), admin.getRole().name(), admin.getFullName());

        product = productRepository.save(Product.builder()
                .title("Robe Wax Test")
                .description("Belle robe")
                .price(BigDecimal.valueOf(15000))
                .condition(ProductCondition.VERY_GOOD)
                .status(ProductStatus.ACTIVE)
                .category(cat)
                .seller(seller)
                .country(senegal)
                .locationCity("Dakar")
                .build());
    }

    @AfterEach
    void tearDown() {
        rateLimitEntryRepository.deleteAll();
    }

    @Test
    @DisplayName("Téléphone vendeur caché par défaut, débloqué après paiement PayTech 500 FCFA, et bot de masquage actif + journalisé")
    void fullContactUnlockAndMaskingBotFlow() throws Exception {
        // 1. Démarrer une conversation -> le numéro du vendeur NE DOIT PAS apparaître dans ConversationDto
        StartConversationRequest startReq = new StartConversationRequest();
        startReq.setProductId(product.getId());
        startReq.setInitialMessage("Bonjour, appelle moi au 77 555 44 33 stp");

        String convJson = mockMvc.perform(post("/api/messages/conversations")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(startReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.sellerPhoneUnlocked").value(false))
                .andExpect(jsonPath("$.data.phoneUnlockFee").value(500))
                .andReturn().getResponse().getContentAsString();

        assertThat(convJson).doesNotContain("+221779988776");
        Long convId = objectMapper.readTree(convJson).path("data").path("id").asLong();

        // Le message initial contenant un numéro a été envoyé mais masqué par le bot
        mockMvc.perform(get("/api/messages/conversations/" + convId)
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].content").value("Bonjour, appelle moi au numéro masqué stp"));

        // 2. Statut de déblocage avant paiement -> locked
        mockMvc.perform(get("/api/contact-unlock/seller/" + seller.getId())
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.unlocked").value(false))
                .andExpect(jsonPath("$.data.feeAmount").value(500))
                .andExpect(jsonPath("$.data.sellerPhone").doesNotExist());

        // 3. Initier le paiement de 500 FCFA
        when(paymentGateway.initiatePayment(any())).thenReturn(
                new PaymentGateway.PaymentInitiationResult(true, "tok_unlock_500", "https://paytech.sn/payment/checkout/tok_unlock_500", "{}")
        );
        when(paymentGateway.verifyIpnSignature(any(), any())).thenReturn(true);
        when(paymentGateway.getPaymentStatus("tok_unlock_500")).thenReturn(
                new PaymentGateway.PaymentStatusResult(true, "complete", "Wave", BigDecimal.valueOf(500), "XOF", "{}")
        );

        InitiateContactUnlockRequest unlockReq = InitiateContactUnlockRequest.builder()
                .sellerId(seller.getId())
                .productId(product.getId())
                .conversationId(convId)
                .paymentMethod(PaymentMethod.WAVE)
                .phoneNumber("771112233")
                .build();

        String initJson = mockMvc.perform(post("/api/contact-unlock/initiate")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(unlockReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.amount").value(500))
                .andExpect(jsonPath("$.data.redirectUrl").value("https://paytech.sn/payment/checkout/tok_unlock_500"))
                .andReturn().getResponse().getContentAsString();

        String ref = objectMapper.readTree(initJson).path("data").path("reference").asText();

        // 4. Simulation IPN PayTech -> débloque le numéro
        PayTechIpnPayload ipn = new PayTechIpnPayload();
        ipn.setTypeEvent("sale_complete");
        ipn.setRefCommand(ref);
        ipn.setToken("tok_unlock_500");
        ipn.setCurrency("XOF");
        ipn.setFinalItemPrice(BigDecimal.valueOf(500));
        ipn.setApiKeySha256(PayTechGateway.sha256Hex("k"));
        ipn.setApiSecretSha256(PayTechGateway.sha256Hex("s"));

        mockMvc.perform(post("/api/payments/ipn")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(ipn)))
                .andExpect(status().isOk());

        // 5. Statut après paiement -> numéro visible !
        mockMvc.perform(get("/api/contact-unlock/seller/" + seller.getId())
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.unlocked").value(true))
                .andExpect(jsonPath("$.data.sellerPhone").value("+221779988776"));

        // 6. Envoi d'un message normal via /api/messages/send avec numéro -> envoyé avec "numéro masqué"
        SendMessageRequest msgReq = new SendMessageRequest();
        msgReq.setConversationId(convId);
        msgReq.setContent("Voici mon whatsapp +221 77 888 99 00 pour 15 000 FCFA");

        mockMvc.perform(post("/api/messages/send")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(msgReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content").value("Voici mon whatsapp numéro masqué pour 15 000 FCFA"));

        // 7. Côté Mainteneur : consultation du journal du bot + 403 pour utilisateur normal
        mockMvc.perform(get("/api/admin/maintenance/contact-bot")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/maintenance/contact-bot")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled").value(true))
                .andExpect(jsonPath("$.data.totalEvents").value(2));

        // 8. Désactivation du bot côté Mainteneur
        mockMvc.perform(put("/api/admin/maintenance/contact-bot/toggle")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled").value(false));

        // Réactiver pour propreté
        mockMvc.perform(put("/api/admin/maintenance/contact-bot/toggle")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled").value(true));
    }
}
