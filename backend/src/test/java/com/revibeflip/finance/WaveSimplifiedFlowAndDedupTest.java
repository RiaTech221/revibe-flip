package com.revibeflip.finance;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.CreateOrderRequest;
import com.revibeflip.dto.finance.FinanceDtos.CompleteSellerPayoutRequest;
import com.revibeflip.dto.finance.FinanceDtos.SubmitWaveProofRequest;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.*;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.repository.*;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.service.OrderService;
import com.revibeflip.service.PendingOrderExpirationScheduler;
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

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class WaveSimplifiedFlowAndDedupTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private PaymentRepository paymentRepository;
    @Autowired private SellerPayoutRepository sellerPayoutRepository;
    @Autowired private OrderService orderService;
    @Autowired private PendingOrderExpirationScheduler expirationScheduler;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;

    @MockitoBean private PaymentGateway paymentGateway;
    @MockitoBean private SmsProvider smsProvider;

    private User admin;
    private User seller;
    private User buyer;
    private Category category;
    private String adminToken;
    private String buyerToken;

    @BeforeEach
    void setUp() {
        admin = saveUser("Khady", "Admin", Role.ROLE_ADMIN);
        seller = saveUser("Moussa", "Vendeur", Role.ROLE_USER);
        buyer = saveUser("Awa", "Acheteuse", Role.ROLE_USER);
        adminToken = jwtUtil.generateToken(admin, admin.getId(), admin.getRole().name(), admin.getFullName());
        buyerToken = jwtUtil.generateToken(buyer, buyer.getId(), buyer.getRole().name(), buyer.getFullName());
        category = categoryRepository.findAll().stream().findFirst().orElseGet(() ->
                categoryRepository.save(Category.builder()
                        .name("Mode Test")
                        .slug("mode-test-" + UUID.randomUUID())
                        .active(true)
                        .build()));
    }

    @Test
    @DisplayName("Anti-doublon PENDING_PAYMENT : cliquer plusieurs fois sur payer réutilise la même commande sans créer de doublon")
    void repeatedCheckoutOnSameProductReusesPendingOrderWithoutDuplicates() {
        Product product = saveProduct("Robe Bazin Unique", new BigDecimal("20000"));

        CreateOrderRequest req1 = new CreateOrderRequest();
        req1.setProductId(product.getId());
        req1.setDeliveryMode(DeliveryMode.DIRECT_HANDOVER);
        req1.setDeliveryAddress("Plateau, Dakar");
        req1.setDeliveryCity("Dakar");
        req1.setDeliveryPhone(buyer.getPhone());

        var first = orderService.createOrder(req1, buyer);

        // L'acheteur recommence avec livraison à domicile -> même commande réutilisée, montant mis à jour
        CreateOrderRequest req2 = new CreateOrderRequest();
        req2.setProductId(product.getId());
        req2.setDeliveryMode(DeliveryMode.HOME_DELIVERY);
        req2.setDeliveryAddress("Mermoz, Dakar");
        req2.setDeliveryCity("Dakar");
        req2.setDeliveryPhone(buyer.getPhone());

        var second = orderService.createOrder(req2, buyer);
        var third = orderService.createOrder(req2, buyer);

        assertThat(second.getId()).isEqualTo(first.getId());
        assertThat(third.getId()).isEqualTo(first.getId());
        assertThat(second.getOrderNumber()).isEqualTo(first.getOrderNumber());
        assertThat(second.getDeliveryFee()).isEqualByComparingTo("2000");

        List<Order> pendingForProduct = orderRepository.findByBuyerIdAndProductIdAndStatusOrderByCreatedAtDesc(
                buyer.getId(), product.getId(), OrderStatus.PENDING_PAYMENT
        );
        assertThat(pendingForProduct).hasSize(1);
    }

    @Test
    @DisplayName("Parcours simplifié 1 clic : déclaration acheteur par tél. Wave (sans ID), confirmation Admin 1 clic, reversement sans réf. obligatoire")
    void oneClickBuyerDeclarationAndOneClickAdminConfirmationAndSimplifiedPayout() throws Exception {
        Product product = saveProduct("Sac Cuir Dakar", new BigDecimal("20000"));
        CreateOrderRequest req = new CreateOrderRequest();
        req.setProductId(product.getId());
        req.setDeliveryMode(DeliveryMode.HOME_DELIVERY);
        req.setDeliveryAddress("Sacré-Cœur, Dakar");
        req.setDeliveryCity("Dakar");
        req.setDeliveryPhone(buyer.getPhone());

        var orderDto = orderService.createOrder(req, buyer);

        // 1. Initiation Wave Manuel
        mockMvc.perform(post("/api/payments/initiate")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"orderId\":" + orderDto.getId() + ",\"paymentMethod\":\"WAVE\",\"phoneNumber\":\"" + buyer.getPhone() + "\"}"))
                .andExpect(status().isOk());

        // 2. Déclaration 1 clic SANS waveTransactionReference (juste numéro Wave pré-rempli)
        mockMvc.perform(post("/api/payments/order/" + orderDto.getId() + "/submit-wave-proof")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(SubmitWaveProofRequest.builder()
                                .payerPhoneNumber(buyer.getPhone())
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PENDING_VERIFICATION"));

        // L'article est réservé mais la commande n'est PAS encore payée (sécurité)
        assertThat(productRepository.findById(product.getId()).orElseThrow().getStatus()).isEqualTo(ProductStatus.RESERVED);
        assertThat(orderRepository.findById(orderDto.getId()).orElseThrow().getStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT);

        Payment payment = paymentRepository.findByOrderId(orderDto.getId()).orElseThrow();
        assertThat(payment.getWaveTransactionReference()).isNull();
        assertThat(payment.getPayerPhoneNumber()).isEqualTo(buyer.getPhone());

        // 3. Confirmation en 1 clic par Khady (Admin) sans passer par /verify-funds
        mockMvc.perform(post("/api/finance/payments/" + payment.getId() + "/confirm")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUCCESS"));

        assertThat(orderRepository.findById(orderDto.getId()).orElseThrow().getStatus()).isEqualTo(OrderStatus.PAID_ESCROW_LOCKED);
        assertThat(productRepository.findById(product.getId()).orElseThrow().getStatus()).isEqualTo(ProductStatus.SOLD);

        // 4. Livraison + confirmation réception + reversement vendeur simplifié sans référence Wave obligatoire
        Order paidOrder = orderRepository.findById(orderDto.getId()).orElseThrow();
        paidOrder.setStatus(OrderStatus.DELIVERED);
        paidOrder.setDeliveryStatus(DeliveryStatus.DELIVERED);
        orderRepository.save(paidOrder);

        mockMvc.perform(post("/api/orders/" + paidOrder.getId() + "/confirm-receipt")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk());

        SellerPayout payout = sellerPayoutRepository.findByOrderId(paidOrder.getId()).orElseThrow();
        mockMvc.perform(post("/api/finance/payouts/" + payout.getId() + "/complete")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CompleteSellerPayoutRequest.builder()
                                .amountSent(payout.getNetAmount())
                                .beneficiaryName(seller.getFullName())
                                .beneficiaryPhone(seller.getPhone())
                                .transferVerified(true)
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));

        SellerPayout completedPayout = sellerPayoutRepository.findById(payout.getId()).orElseThrow();
        assertThat(completedPayout.getWaveTransferReference()).startsWith("WV-PAYOUT-");
    }

    @Test
    @DisplayName("Expiration automatique : clôture les PENDING_PAYMENT abandonnées mais protège celles en PENDING_VERIFICATION")
    void schedulerExpiresUnpaidDraftsButProtectsSubmittedPayments() {
        Product pAbandoned = saveProduct("Chemise Abandonnée", new BigDecimal("10000"));
        Product pSubmitted = saveProduct("Boubou Payé En Vérif", new BigDecimal("15000"));

        CreateOrderRequest req1 = new CreateOrderRequest();
        req1.setProductId(pAbandoned.getId());
        req1.setDeliveryMode(DeliveryMode.DIRECT_HANDOVER);
        req1.setDeliveryAddress("Dakar");
        req1.setDeliveryCity("Dakar");
        req1.setDeliveryPhone(buyer.getPhone());
        var abandonedDto = orderService.createOrder(req1, buyer);

        Order abandoned = orderRepository.findById(abandonedDto.getId()).orElseThrow();
        abandoned.setReservationExpiresAt(LocalDateTime.now().minusMinutes(10));
        orderRepository.save(abandoned);

        CreateOrderRequest req2 = new CreateOrderRequest();
        req2.setProductId(pSubmitted.getId());
        req2.setDeliveryMode(DeliveryMode.DIRECT_HANDOVER);
        req2.setDeliveryAddress("Dakar");
        req2.setDeliveryCity("Dakar");
        req2.setDeliveryPhone(buyer.getPhone());
        var submittedDto = orderService.createOrder(req2, buyer);

        Order submitted = orderRepository.findById(submittedDto.getId()).orElseThrow();
        submitted.setReservationExpiresAt(LocalDateTime.now().minusMinutes(10));
        orderRepository.save(submitted);
        paymentRepository.save(Payment.builder()
                .order(submitted)
                .paymentMethod(PaymentMethod.WAVE)
                .providerMode(PaymentProviderMode.WAVE_MANUAL)
                .transactionReference(submitted.getOrderNumber())
                .amount(submitted.getTotalAmount())
                .validationFee(submitted.getValidationFee())
                .payerPhoneNumber(buyer.getPhone())
                .status(PaymentStatus.PENDING_VERIFICATION)
                .escrowStatus(EscrowStatus.LOCKED)
                .build());

        expirationScheduler.expireAbandonedPendingOrders();

        assertThat(orderRepository.findById(abandoned.getId()).orElseThrow().getStatus()).isEqualTo(OrderStatus.EXPIRED);
        assertThat(orderRepository.findById(submitted.getId()).orElseThrow().getStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT);
    }

    private User saveUser(String first, String last, Role role) {
        return userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .email(first.toLowerCase() + "-" + UUID.randomUUID().toString().substring(0, 6) + "@revibeflip.tech")
                .firstName(first)
                .lastName(last)
                .password(passwordEncoder.encode("Passer123!"))
                .role(role)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .isSuspended(false)
                .build());
    }

    private Product saveProduct(String title, BigDecimal price) {
        return productRepository.save(Product.builder()
                .title(title)
                .description("Article test Wave")
                .price(price)
                .seller(seller)
                .category(category)
                .condition(ProductCondition.VERY_GOOD)
                .status(ProductStatus.ACTIVE)
                .locationCity("Dakar")
                .build());
    }
}
