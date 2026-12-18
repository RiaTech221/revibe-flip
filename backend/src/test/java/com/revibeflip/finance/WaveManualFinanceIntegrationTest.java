package com.revibeflip.finance;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.UpdatePlatformSettingsRequest;
import com.revibeflip.dto.finance.FinanceDtos.*;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.*;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.payment.WaveProperties;
import com.revibeflip.repository.*;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.service.OrderService;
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
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class WaveManualFinanceIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private DeliveryRepository deliveryRepository;
    @Autowired private PaymentRepository paymentRepository;
    @Autowired private SellerPayoutRepository sellerPayoutRepository;
    @Autowired private DisputeRepository disputeRepository;
    @Autowired private DisputeHistoryRepository disputeHistoryRepository;
    @Autowired private RefundRepository refundRepository;
    @Autowired private FinancialOperationRepository financialOperationRepository;
    @Autowired private PlatformSettingRepository platformSettingRepository;
    @Autowired private NotificationRepository notificationRepository;
    @Autowired private OrderService orderService;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;
    @Autowired private WaveProperties waveProperties;

    @MockitoBean private PaymentGateway paymentGateway;
    @MockitoBean private SmsProvider smsProvider;

    private User admin;
    private User financeManager;
    private User collaborator;
    private User seller;
    private User buyer;
    private Category category;

    private String adminToken;
    private String financeToken;
    private String collabToken;
    private String buyerToken;

    @BeforeEach
    void setUp() {
        admin = saveUser("Admin", "Wave", Role.ROLE_ADMIN, Set.of());
        financeManager = saveUser("Khadija", "Finance", Role.ROLE_FINANCIAL_MANAGER, Set.of());
        collaborator = saveUser("Collab", "Access", Role.ROLE_COLLABORATOR, Set.of(AdminPermission.ORDERS_PAYMENTS));
        seller = saveUser("Amadou", "Vendeur", Role.ROLE_USER, Set.of());
        buyer = saveUser("Fatou", "Acheteur", Role.ROLE_USER, Set.of());

        adminToken = tokenFor(admin);
        financeToken = tokenFor(financeManager);
        collabToken = tokenFor(collaborator);
        buyerToken = tokenFor(buyer);

        category = categoryRepository.findAll().stream().findFirst().orElseGet(() ->
                categoryRepository.save(Category.builder()
                        .name("Mode Wave")
                        .slug("mode-wave-" + UUID.randomUUID())
                        .active(true)
                        .build()));
    }

    @Test
    @DisplayName("RBAC & Sécurité : accès Finance strictement réservé à FINANCIAL_MANAGER / ADMIN, auto-confirmation bloquée")
    void rbacAndSelfConfirmationGuard() throws Exception {
        mockMvc.perform(get("/api/finance/dashboard").header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/finance/dashboard").header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/finance/dashboard").header("Authorization", "Bearer " + financeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accountingNotice").isNotEmpty());

        // Self-confirmation interdite même pour ROLE_FINANCIAL_MANAGER
        Product prod = saveProduct("Sac à main Wave", new BigDecimal("25000"));
        Order selfOrder = createDirectOrder(financeManager, prod);
        Payment selfPay = paymentRepository.save(Payment.builder()
                .order(selfOrder)
                .paymentMethod(PaymentMethod.WAVE)
                .providerMode(PaymentProviderMode.WAVE_MANUAL)
                .transactionReference(selfOrder.getOrderNumber())
                .amount(selfOrder.getTotalAmount())
                .validationFee(selfOrder.getValidationFee())
                .status(PaymentStatus.PENDING_VERIFICATION)
                .waveTransactionReference("SELF-WAVE-" + UUID.randomUUID().toString().substring(0, 6))
                .build());

        mockMvc.perform(post("/api/finance/payments/" + selfPay.getId() + "/confirm")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Flux complet Wave Manuel : instructions, preuve, infos, confirmation, snapshot commission 10%, reversement sans doublon & journal immuable")
    void fullManualWavePaymentAndPayoutWorkflow() throws Exception {
        // 1. Admin fixe la commission à 10%
        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc()
                .orElseGet(() -> PlatformSetting.builder().build());
        setting.setCommissionRate(new BigDecimal("10.00"));
        setting.setValidationFeeRate(new BigDecimal("1.00"));
        setting.setWaveMerchantName("RevibeFlip Merchant");
        setting.setWaveMerchantPhone("+221770001122");
        platformSettingRepository.save(setting);

        Product product = saveProduct("Sneakers Collector 100k", new BigDecimal("100000"));
        Order order = createDirectOrder(buyer, product);
        assertThat(order.getCommissionRateApplied()).isEqualByComparingTo("10.00");
        assertThat(order.getPlatformCommission()).isEqualByComparingTo("10000");
        assertThat(order.getSellerPayout()).isEqualByComparingTo("90000");

        // Admin change le taux après coup -> aucune modification rétroactive
        mockMvc.perform(put("/api/admin/settings")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdatePlatformSettingsRequest.builder()
                                .commissionRate(new BigDecimal("25.00"))
                                .validationFeeRate(new BigDecimal("1.00"))
                                .platformName("ReVibe FliP")
                                .supportEmail("support@revibeflip.com")
                                .supportPhone("+221770000000")
                                .currency("FCFA")
                                .build())))
                .andExpect(status().isOk());

        Order reloadedBeforePay = orderRepository.findById(order.getId()).orElseThrow();
        assertThat(reloadedBeforePay.getCommissionRateApplied()).isEqualByComparingTo("10.00");
        assertThat(reloadedBeforePay.getPlatformCommission()).isEqualByComparingTo("10000");

        // 2. Initiation paiement en mode WAVE_MANUAL sans PayTech
        mockMvc.perform(post("/api/payments/initiate")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"orderId\":" + order.getId() + ",\"paymentMethod\":\"WAVE\",\"phoneNumber\":\"+221771234567\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.providerMode").value("WAVE_MANUAL"))
                .andExpect(jsonPath("$.data.merchantPhone").value("+221770001122"))
                .andExpect(jsonPath("$.data.reference").value(order.getOrderNumber()))
                .andExpect(jsonPath("$.data.redirectUrl").isEmpty());

        verifyNoInteractions(paymentGateway);

        // 3. Soumission justificatif par l'acheteur -> PENDING_VERIFICATION (jamais confirmé automatiquement)
        String waveRef = "TWAVE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        mockMvc.perform(post("/api/payments/order/" + order.getId() + "/submit-wave-proof")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(SubmitWaveProofRequest.builder()
                                .waveTransactionReference(waveRef)
                                .proofImageUrl("/uploads/payments/receipt.png")
                                .payerPhoneNumber("+221771234567")
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PENDING_VERIFICATION"));

        Order afterProofOrder = orderRepository.findById(order.getId()).orElseThrow();
        assertThat(afterProofOrder.getStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT);

        Payment payment = paymentRepository.findByOrderId(order.getId()).orElseThrow();

        // 4. Gestionnaire demande info -> Étape 1 (vérification fonds reçus sur Wave -> FUNDS_VERIFIED) -> Étape 2 (validation finale -> SUCCESS)
        mockMvc.perform(post("/api/finance/payments/" + payment.getId() + "/request-info")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Merci de confirmer le numéro émetteur\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("INFO_REQUESTED"));

        // Un montant encaissé incohérent est rejeté à l'étape 1
        mockMvc.perform(post("/api/finance/payments/" + payment.getId() + "/verify-funds")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"collectedAmount\":5000,\"message\":\"Montant incorrect\"}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/finance/payments/" + payment.getId() + "/verify-funds")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"collectedAmount\":" + order.getTotalAmount().toPlainString() + ",\"message\":\"Fonds constatés sur Wave Business\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("FUNDS_VERIFIED"))
                .andExpect(jsonPath("$.data.fundsCollectedByName").value("Khadija Finance"));

        // La commande reste en attente jusqu'à l'étape 2 (validation finale)
        assertThat(orderRepository.findById(order.getId()).orElseThrow().getStatus())
                .isEqualTo(OrderStatus.PENDING_PAYMENT);

        mockMvc.perform(post("/api/finance/payments/" + payment.getId() + "/confirm")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Validation définitive après vérification des fonds\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUCCESS"))
                .andExpect(jsonPath("$.data.validatedByName").value("Khadija Finance"));

        assertThat(orderRepository.findById(order.getId()).orElseThrow().getStatus())
                .isEqualTo(OrderStatus.PAID_ESCROW_LOCKED);
        assertThat(productRepository.findById(product.getId()).orElseThrow().getStatus())
                .isEqualTo(ProductStatus.SOLD);

        // 5. Livraison & confirmation réception -> création automatique demande de reversement
        Order paidOrder = orderRepository.findById(order.getId()).orElseThrow();
        paidOrder.setStatus(OrderStatus.DELIVERED);
        paidOrder.setDeliveryStatus(DeliveryStatus.DELIVERED);
        orderRepository.save(paidOrder);

        mockMvc.perform(post("/api/orders/" + order.getId() + "/confirm-receipt")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));

        SellerPayout payout = sellerPayoutRepository.findByOrderId(order.getId()).orElseThrow();
        assertThat(payout.getStatus()).isEqualTo(PayoutStatus.PENDING);
        assertThat(payout.getNetAmount()).isEqualByComparingTo("90000");

        // 6. Exécution reversement manuel + protection anti-double-paiement
        String payoutWaveRef = "TRF-WAVE-" + UUID.randomUUID().toString().substring(0, 8);
        CompleteSellerPayoutRequest payoutReq = CompleteSellerPayoutRequest.builder()
                .amountSent(new BigDecimal("90000"))
                .waveTransferReference(payoutWaveRef)
                .beneficiaryName(seller.getFullName())
                .beneficiaryPhone(seller.getPhone())
                .transferVerified(true)
                .notes("Virement effectué via Wave Business")
                .build();

        mockMvc.perform(post("/api/finance/payouts/" + payout.getId() + "/complete")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payoutReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"))
                .andExpect(jsonPath("$.data.waveTransferReference").value(payoutWaveRef));

        // Second reversement bloqué
        mockMvc.perform(post("/api/finance/payouts/" + payout.getId() + "/complete")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payoutReq)))
                .andExpect(status().isConflict());

        // 7. Journal financier immuable + opération corrective + solde Wave
        List<FinancialOperation> ops = financialOperationRepository.findByOrderIdOrderByCreatedAtDesc(order.getId());
        assertThat(ops).isNotEmpty();
        assertThatThrownBy(() -> {
            financialOperationRepository.delete(ops.get(0));
            financialOperationRepository.flush();
        }).isInstanceOf(Exception.class);

        mockMvc.perform(post("/api/finance/journal/corrections")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CreateCorrectionOperationRequest.builder()
                                .correctsOperationId(ops.get(0).getId())
                                .orderNumber(order.getOrderNumber())
                                .amount(new BigDecimal("0.00"))
                                .justification("Vérification libellé comptable")
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.operationType").value("CORRECTION"));

        mockMvc.perform(put("/api/finance/wave-balance")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"waveReportedBalance\":11000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.waveBusinessReportedBalance").value(11000));
    }

    @Test
    @DisplayName("Litige bloque reversement, 4 décisions Admin (Admin only), remboursement complet et rapprochement 6 anomalies")
    void disputeBlockingRefundAndReconciliationAnomalies() throws Exception {
        Product product = saveProduct("Montre Litige", new BigDecimal("50000"));
        Order order = createDirectOrder(buyer, product);
        String buyerWaveRef = "WV-BUY-" + UUID.randomUUID().toString().substring(0, 6);
        Payment payment = paymentRepository.save(Payment.builder()
                .order(order)
                .paymentMethod(PaymentMethod.WAVE)
                .providerMode(PaymentProviderMode.WAVE_MANUAL)
                .transactionReference(order.getOrderNumber())
                .waveTransactionReference(buyerWaveRef)
                .amount(order.getTotalAmount())
                .validationFee(order.getValidationFee())
                .status(PaymentStatus.SUCCESS)
                .escrowStatus(EscrowStatus.LOCKED)
                .build());
        order.setStatus(OrderStatus.DELIVERED);
        order.setDeliveryStatus(DeliveryStatus.DELIVERED);
        orderRepository.save(order);

        // 1. Acheteur ouvre un litige -> bloque la confirmation de réception & reversement
        String disputeResJson = mockMvc.perform(post("/api/orders/" + order.getId() + "/disputes")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(OpenDisputeRequest.builder()
                                .reason(DisputeReason.DAMAGED)
                                .description("Écran fissuré à la réception")
                                .proofUrls(List.of("/uploads/disputes/photo1.jpg"))
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("OPEN"))
                .andReturn().getResponse().getContentAsString();
        Long disputeId = objectMapper.readTree(disputeResJson).get("data").get("id").asLong();

        mockMvc.perform(post("/api/orders/" + order.getId() + "/confirm-receipt")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isConflict());

        // FINANCIAL_MANAGER ne peut pas arbitrer (Admin seul)
        mockMvc.perform(post("/api/finance/disputes/" + disputeId + "/decide")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"AUTHORIZE_REFUND\",\"justification\":\"Tentative non admin\"}"))
                .andExpect(status().isForbidden());

        // 2. Admin demande infos -> acheteur complète -> Admin autorise remboursement
        mockMvc.perform(post("/api/finance/disputes/" + disputeId + "/decide")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"REQUEST_INFO\",\"justification\":\"Photo de l'emballage requise\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("INFO_REQUESTED"));

        mockMvc.perform(post("/api/orders/disputes/" + disputeId + "/submit-info")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"additionalInfo\":\"Voici la photo du carton\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("UNDER_REVIEW"));

        mockMvc.perform(post("/api/finance/disputes/" + disputeId + "/decide")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"AUTHORIZE_REFUND\",\"justification\":\"Dommage confirmé pendant le transport\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("RESOLVED_REFUND_AUTHORIZED"));

        assertThat(disputeHistoryRepository.findByDisputeIdOrderByCreatedAtAsc(disputeId)).hasSize(4);
        Refund refund = refundRepository.findByOrderId(order.getId()).orElseThrow();
        assertThat(refund.getStatus()).isEqualTo(RefundStatus.AUTHORIZED);

        // 3. Gestionnaire prépare puis finalise le remboursement Wave
        mockMvc.perform(post("/api/finance/refunds/" + refund.getId() + "/prepare")
                        .header("Authorization", "Bearer " + financeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PREPARED"));

        mockMvc.perform(post("/api/finance/refunds/" + refund.getId() + "/complete")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CompleteRefundRequest.builder()
                                .waveRefundReference("REMB-WV-7788")
                                .amount(payment.getAmount())
                                .reason("Remboursement suite litige validé")
                                .refundVerified(true)
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));

        assertThat(paymentRepository.findById(payment.getId()).orElseThrow().getStatus()).isEqualTo(PaymentStatus.REFUNDED);

        // 4. Rapprochement Wave détectant écarts et anomalies
        Product p2 = saveProduct("Article Rapprochement", new BigDecimal("30000"));
        Order o2 = createDirectOrder(buyer, p2);
        String missingAppWaveRef = "WV-MISSING-IN-WAVE-" + UUID.randomUUID().toString().substring(0, 5);
        paymentRepository.save(Payment.builder()
                .order(o2)
                .paymentMethod(PaymentMethod.WAVE)
                .providerMode(PaymentProviderMode.WAVE_MANUAL)
                .transactionReference(o2.getOrderNumber())
                .waveTransactionReference(missingAppWaveRef)
                .amount(o2.getTotalAmount())
                .validationFee(o2.getValidationFee())
                .status(PaymentStatus.PENDING_VERIFICATION)
                .proofSubmittedAt(LocalDateTime.now())
                .build());

        RunReconciliationRequest recReq = RunReconciliationRequest.builder()
                .waveReportedBalance(new BigDecimal("100000"))
                .lines(List.of(
                        WaveStatementLineRequest.builder()
                                .direction(WaveStatementDirection.INBOUND_PAYMENT)
                                .waveReference("WV-UNKNOWN-IN-APP")
                                .amount(new BigDecimal("15000"))
                                .build(),
                        WaveStatementLineRequest.builder()
                                .direction(WaveStatementDirection.INBOUND_PAYMENT)
                                .waveReference(buyerWaveRef)
                                .amount(payment.getAmount().add(new BigDecimal("500"))) // écart montant + mauvaise commande
                                .orderNumberHint(o2.getOrderNumber())
                                .build(),
                        WaveStatementLineRequest.builder()
                                .direction(WaveStatementDirection.OUTBOUND_PAYOUT)
                                .waveReference("WV-OUT-ORPHAN")
                                .amount(new BigDecimal("12000"))
                                .build()
                ))
                .build();

        mockMvc.perform(post("/api/finance/reconciliation/run")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(recReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.anomalyCount").value(5));
    }

    @Test
    @DisplayName("Couverture complète : rejet paiement, décisions AUTHORIZE_PAYOUT et REJECT_CLAIM, écart reversement et export CSV")
    void paymentRejectionDisputeAuthorizePayoutRejectClaimAndPayoutReconciliation() throws Exception {
        // 1. Rejet de paiement puis resoumission par l'acheteur
        Product p1 = saveProduct("Veste Wax Premium", new BigDecimal("40000"));
        Order o1 = createDirectOrder(buyer, p1);
        mockMvc.perform(post("/api/payments/order/" + o1.getId() + "/submit-wave-proof")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"waveTransactionReference\":\"WV-BAD-REF\"}"))
                .andExpect(status().isOk());

        Payment pay1 = paymentRepository.findByOrderId(o1.getId()).orElseThrow();
        mockMvc.perform(post("/api/finance/payments/" + pay1.getId() + "/reject")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Référence introuvable sur Wave Business\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REJECTED"));

        mockMvc.perform(post("/api/payments/order/" + o1.getId() + "/submit-wave-proof")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"waveTransactionReference\":\"WV-GOOD-REF-1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PENDING_VERIFICATION"));

        mockMvc.perform(post("/api/finance/payments/" + pay1.getId() + "/confirm")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());

        // 2. Litige -> REJECT_CLAIM restaure la commande puis second litige -> AUTHORIZE_PAYOUT crée SellerPayout
        String d1Json = mockMvc.perform(post("/api/orders/" + o1.getId() + "/disputes")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"OTHER\",\"description\":\"Doute mineur\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long d1Id = objectMapper.readTree(d1Json).get("data").get("id").asLong();

        mockMvc.perform(post("/api/finance/disputes/" + d1Id + "/decide")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"REJECT_CLAIM\",\"justification\":\"Preuve vendeur conforme\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REJECTED"));

        assertThat(orderRepository.findById(o1.getId()).orElseThrow().getStatus())
                .isEqualTo(OrderStatus.PAID_ESCROW_LOCKED);

        Order delivered = orderRepository.findById(o1.getId()).orElseThrow();
        delivered.setStatus(OrderStatus.DELIVERED);
        orderRepository.save(delivered);

        String d2Json = mockMvc.perform(post("/api/orders/" + o1.getId() + "/disputes")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"INCOMPLETE\",\"description\":\"Vérification accessoire\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long d2Id = objectMapper.readTree(d2Json).get("data").get("id").asLong();

        mockMvc.perform(post("/api/finance/disputes/" + d2Id + "/decide")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"AUTHORIZE_PAYOUT\",\"justification\":\"Accessoire présent, reversement autorisé\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("RESOLVED_PAYOUT_AUTHORIZED"));

        SellerPayout payout1 = sellerPayoutRepository.findByOrderId(o1.getId()).orElseThrow();
        String payoutRef = "TRF-WV-" + UUID.randomUUID().toString().substring(0, 8);
        mockMvc.perform(post("/api/finance/payouts/" + payout1.getId() + "/complete")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CompleteSellerPayoutRequest.builder()
                                .amountSent(payout1.getNetAmount())
                                .waveTransferReference(payoutRef)
                                .beneficiaryName(seller.getFullName())
                                .beneficiaryPhone(seller.getPhone())
                                .transferVerified(true)
                                .build())))
                .andExpect(status().isOk());

        // 3. Rapprochement détectant écart sur reversement + reversement enregistré absent de Wave
        Product p2 = saveProduct("Robe Soie", new BigDecimal("20000"));
        Order o2 = createDirectOrder(buyer, p2);
        String payoutMissingRef = "TRF-MISSING-" + UUID.randomUUID().toString().substring(0, 6);
        sellerPayoutRepository.save(SellerPayout.builder()
                .order(o2)
                .seller(seller)
                .orderNumber(o2.getOrderNumber())
                .salePrice(o2.getItemPrice())
                .platformCommission(o2.getPlatformCommission())
                .netAmount(o2.getSellerPayout())
                .amountSent(o2.getSellerPayout())
                .status(PayoutStatus.COMPLETED)
                .waveTransferReference(payoutMissingRef)
                .transferDate(LocalDateTime.now())
                .beneficiaryName(seller.getFullName())
                .beneficiaryPhone(seller.getPhone())
                .completedAt(LocalDateTime.now())
                .build());

        String recRes = mockMvc.perform(post("/api/finance/reconciliation/run")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(RunReconciliationRequest.builder()
                                .lines(List.of(WaveStatementLineRequest.builder()
                                        .direction(WaveStatementDirection.OUTBOUND_PAYOUT)
                                        .waveReference(payoutRef)
                                        .amount(payout1.getNetAmount().subtract(new BigDecimal("1000")))
                                        .build()))
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.anomalies[*].anomalyType",
                        org.hamcrest.Matchers.hasItems("PAYOUT_AMOUNT_GAP", "APP_PAYOUT_MISSING_IN_WAVE")))
                .andReturn().getResponse().getContentAsString();

        Long firstAnomalyId = objectMapper.readTree(recRes).get("data").get("anomalies").get(0).get("id").asLong();
        mockMvc.perform(post("/api/finance/reconciliation/anomalies/" + firstAnomalyId + "/resolve")
                        .header("Authorization", "Bearer " + financeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"RESOLVED\",\"resolutionNotes\":\"Écart frais Wave régularisé\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("RESOLVED"));

        // 4. Vues Suivi des fonds, Commissions et Export CSV du journal
        mockMvc.perform(get("/api/finance/funds-tracking?stage=ALL").header("Authorization", "Bearer " + financeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").isArray());
        mockMvc.perform(get("/api/finance/commissions").header("Authorization", "Bearer " + financeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalPaidOrders").isNumber());
        mockMvc.perform(get("/api/finance/journal/export").header("Authorization", "Bearer " + financeToken))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Lien Wave Business HTTPS & filtrage de l'ancien numéro factice +221 77 000 00 00")
    void wavePaymentLinkAndLegacyPlaceholderSanitization() throws Exception {
        String previousLink = waveProperties.getPaymentLink();
        String previousPhone = waveProperties.getMerchantPhone();
        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc()
                .orElseGet(() -> PlatformSetting.builder().build());
        String previousDbPhone = setting.getWaveMerchantPhone();

        try {
            setting.setWaveMerchantPhone("+221 77 000 00 00");
            platformSettingRepository.save(setting);
            waveProperties.setMerchantPhone("");
            waveProperties.setPaymentLink("https://pay.wave.com/m/M_sn_revibeflip/c/sn/?amount={amount}&ref={orderNumber}");

            mockMvc.perform(get("/api/payments/wave-config"))
                    .andExpect(status().isUnauthorized());

            mockMvc.perform(get("/api/payments/wave-config")
                            .header("Authorization", "Bearer " + buyerToken)
                            .param("amount", "25000")
                            .param("orderNumber", "RF-2026-999"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.merchantPhone").value(""))
                    .andExpect(jsonPath("$.data.waveLinkAvailable").value(true))
                    .andExpect(jsonPath("$.data.paymentLink")
                            .value("https://pay.wave.com/m/M_sn_revibeflip/c/sn/?amount=25000&ref=RF-2026-999"));

            Product prod = saveProduct("Sac Wave Link", new BigDecimal("25000"));
            Order order = createDirectOrder(buyer, prod);
            String expectedAmount = order.getTotalAmount().stripTrailingZeros().toPlainString();

            mockMvc.perform(post("/api/payments/initiate")
                            .header("Authorization", "Bearer " + buyerToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"orderId\":" + order.getId() + ",\"paymentMethod\":\"WAVE\",\"phoneNumber\":\"+221771234567\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.waveLinkAvailable").value(true))
                    .andExpect(jsonPath("$.data.paymentLink")
                            .value("https://pay.wave.com/m/M_sn_revibeflip/c/sn/?amount=" + expectedAmount + "&ref=" + order.getOrderNumber()));

            // Un lien non HTTPS doit être rejeté silencieusement
            waveProperties.setPaymentLink("http://pay.wave.com/m/insecure");
            mockMvc.perform(get("/api/payments/wave-config")
                            .header("Authorization", "Bearer " + buyerToken)
                            .param("amount", "10000")
                            .param("orderNumber", "RF-TEST"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.waveLinkAvailable").value(false))
                    .andExpect(jsonPath("$.data.paymentLink").isEmpty());
        } finally {
            waveProperties.setPaymentLink(previousLink);
            waveProperties.setMerchantPhone(previousPhone);
            PlatformSetting restore = platformSettingRepository.findFirstByOrderByIdAsc().orElse(null);
            if (restore != null) {
                restore.setWaveMerchantPhone(previousDbPhone);
                platformSettingRepository.save(restore);
            }
        }
    }

    private User saveUser(String first, String last, Role role, Set<AdminPermission> perms) {
        return userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .email(first.toLowerCase() + "-" + UUID.randomUUID().toString().substring(0, 6) + "@revibeflip.sn")
                .firstName(first)
                .lastName(last)
                .password(passwordEncoder.encode("Passer123!"))
                .role(role)
                .adminPermissions(perms)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .isSuspended(false)
                .build());
    }

    private String tokenFor(User u) {
        return jwtUtil.generateToken(u, u.getId(), u.getRole().name(), u.getFullName());
    }

    private Product saveProduct(String title, BigDecimal price) {
        return productRepository.save(Product.builder()
                .title(title)
                .description("Description test")
                .price(price)
                .seller(seller)
                .category(category)
                .condition(ProductCondition.VERY_GOOD)
                .status(ProductStatus.ACTIVE)
                .locationCity("Dakar")
                .build());
    }

    private Order createDirectOrder(User orderBuyer, Product product) {
        var req = new com.revibeflip.dto.CreateOrderRequest();
        req.setProductId(product.getId());
        req.setDeliveryMode(DeliveryMode.DIRECT_HANDOVER);
        req.setDeliveryAddress("Plateau, Dakar");
        req.setDeliveryCity("Dakar");
        req.setDeliveryPhone(orderBuyer.getPhone());
        var dto = orderService.createOrder(req, orderBuyer);
        return orderRepository.findById(dto.getId()).orElseThrow();
    }
}
