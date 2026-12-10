package com.revibeflip.controller;

import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.*;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.repository.*;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.service.RefreshTokenService;
import com.revibeflip.service.SystemErrorTracker;
import com.revibeflip.sms.OtpRateLimiter;
import com.revibeflip.sms.SmsProvider;
import com.revibeflip.support.TestPhoneGenerator;
import jakarta.servlet.http.Cookie;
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
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class MaintenanceRecoveryIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private UserRepository userRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private PaymentRepository paymentRepository;
    @Autowired private LedgerEntryRepository ledgerEntryRepository;
    @Autowired private RateLimitEntryRepository rateLimitEntryRepository;
    @Autowired private RefreshTokenRepository refreshTokenRepository;
    @Autowired private AdminActionLogRepository adminActionLogRepository;
    @Autowired private RefreshTokenService refreshTokenService;
    @Autowired private SystemErrorTracker systemErrorTracker;
    @Autowired private OtpRateLimiter otpRateLimiter;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;

    @MockitoBean private PaymentGateway paymentGateway;
    @MockitoBean private SmsProvider smsProvider;

    private User adminUser;
    private String adminToken;
    private String collabToken;

    @BeforeEach
    void setUp() {
        rateLimitEntryRepository.deleteAll();
        adminUser = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .firstName("Super")
                .lastName("Mainteneur")
                .password(passwordEncoder.encode("Admin1234!"))
                .role(Role.ROLE_ADMIN)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .isSuspended(false)
                .build());
        adminToken = jwtUtil.generateToken(adminUser, adminUser.getId(), adminUser.getRole().name(), adminUser.getFullName());

        User collab = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22178"))
                .firstName("Collab")
                .lastName("Test")
                .password(passwordEncoder.encode("Collab123!"))
                .role(Role.ROLE_COLLABORATOR)
                .adminPermissions(Set.of(AdminPermission.DASHBOARD, AdminPermission.ORDERS_PAYMENTS, AdminPermission.USERS))
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .isSuspended(false)
                .build());
        collabToken = jwtUtil.generateToken(collab, collab.getId(), collab.getRole().name(), collab.getFullName());
    }

    @AfterEach
    void tearDown() {
        rateLimitEntryRepository.deleteAll();
    }

    @Test
    @DisplayName("Sécurité : un collaborateur n'a pas accès à l'espace mainteneur (403 Forbidden)")
    void collaboratorForbiddenOnMaintenanceEndpoints() throws Exception {
        mockMvc.perform(get("/api/admin/maintenance/overview")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Relance unique sans doublon d'une libération de fonds bloquée (concurrence + séquentiel + audit)")
    void retryBlockedPayout_executesOnceWithoutDuplicatesAndLogsAudit() throws Exception {
        User seller = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .firstName("Vendeur")
                .lastName("Bloque")
                .password(passwordEncoder.encode("Passer123!"))
                .role(Role.ROLE_USER)
                .isVerified(true)
                .build());

        User buyer = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22176"))
                .firstName("Acheteur")
                .lastName("Test")
                .password(passwordEncoder.encode("Passer123!"))
                .role(Role.ROLE_USER)
                .isVerified(true)
                .build());

        Category cat = categoryRepository.findAll().stream().findFirst().orElseGet(() ->
                categoryRepository.save(Category.builder().name("Mode Maint").slug("mode-maint-" + UUID.randomUUID()).active(true).build()));

        Product product = productRepository.save(Product.builder()
                .title("Boubou Maintenance")
                .description("Test relance")
                .price(new BigDecimal("20000"))
                .seller(seller)
                .category(cat)
                .condition(ProductCondition.VERY_GOOD)
                .status(ProductStatus.SOLD)
                .locationCity("Dakar")
                .build());

        Order order = orderRepository.save(Order.builder()
                .orderNumber("RF-MAINT-" + UUID.randomUUID().toString().substring(0, 8))
                .buyer(buyer)
                .seller(seller)
                .product(product)
                .itemPrice(new BigDecimal("20000"))
                .validationFee(new BigDecimal("200"))
                .deliveryFee(new BigDecimal("1500"))
                .totalAmount(new BigDecimal("21700"))
                .platformCommission(new BigDecimal("4000"))
                .sellerPayout(new BigDecimal("16000"))
                .deliveryMode(DeliveryMode.HOME_DELIVERY)
                .status(OrderStatus.COMPLETED)
                .deliveryStatus(DeliveryStatus.DELIVERED)
                .build());

        Payment payment = paymentRepository.save(Payment.builder()
                .order(order)
                .paymentMethod(PaymentMethod.WAVE)
                .transactionReference("TXN-MAINT-" + UUID.randomUUID())
                .amount(new BigDecimal("21700"))
                .validationFee(new BigDecimal("200"))
                .status(PaymentStatus.SUCCESS)
                .escrowStatus(EscrowStatus.LOCKED)
                .payoutStatus(PayoutStatus.MANUAL_REQUIRED)
                .payoutReference("PAYOUT-FAILED-" + UUID.randomUUID())
                .payerPhoneNumber(buyer.getPhone())
                .build());

        when(paymentGateway.initiateTransfer(any())).thenAnswer(inv -> {
            Thread.sleep(80);
            PaymentGateway.TransferRequest req = inv.getArgument(0);
            return new PaymentGateway.TransferResult(true, req.externalId(), "PROCESSING", "{}");
        });

        // 2 appels simultanés sur la même commande bloquée
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);

        Callable<Integer> callRetry = () -> {
            ready.countDown();
            start.await();
            return mockMvc.perform(post("/api/admin/maintenance/payouts/" + order.getId() + "/retry")
                            .header("Authorization", "Bearer " + adminToken))
                    .andReturn()
                    .getResponse()
                    .getStatus();
        };

        Future<Integer> f1 = pool.submit(callRetry);
        Future<Integer> f2 = pool.submit(callRetry);
        ready.await();
        start.countDown();

        int s1 = f1.get(10, TimeUnit.SECONDS);
        int s2 = f2.get(10, TimeUnit.SECONDS);
        pool.shutdown();

        assertThat(List.of(s1, s2)).containsExactlyInAnyOrder(200, 409);

        // Un seul appel prestataire et aucune écriture en double
        verify(paymentGateway, times(1)).initiateTransfer(any());

        List<LedgerEntry> entries = ledgerEntryRepository.findByOrderIdOrderByCreatedAtAsc(order.getId());
        assertThat(entries.stream().filter(e -> e.getEntryType() == LedgerEntryType.SELLER_PAYOUT).count()).isEqualTo(1);
        assertThat(entries.stream().filter(e -> e.getEntryType() == LedgerEntryType.PLATFORM_COMMISSION).count()).isEqualTo(1);

        Payment updatedPayment = paymentRepository.findById(payment.getId()).orElseThrow();
        assertThat(updatedPayment.getEscrowStatus()).isEqualTo(EscrowStatus.RELEASED_TO_SELLER);

        // Une tentative ultérieure séquentielle est également rejetée (409)
        mockMvc.perform(post("/api/admin/maintenance/payouts/" + order.getId() + "/retry")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isConflict());

        verify(paymentGateway, times(1)).initiateTransfer(any());

        // Audit journalisé
        assertThat(adminActionLogRepository.findTop20ByOrderByCreatedAtDesc())
                .anyMatch(l -> "MAINTENANCE_PAYOUT_RETRY".equals(l.getActionType())
                        && String.valueOf(order.getId()).equals(l.getTargetId()));
    }

    @Test
    @DisplayName("Déblocage utilisateur bloqué par OTP et limite de débit + journalisation")
    void unblockUserOtpAndRateLimit_resetsCountersAndAllowsAccess() throws Exception {
        String phone = TestPhoneGenerator.nextPhone("+22177");
        User blockedUser = userRepository.save(User.builder()
                .phone(phone)
                .email("otp-blocked-" + UUID.randomUUID() + "@revibeflip.sn")
                .firstName("Ibrahima")
                .lastName("Bloque")
                .password(passwordEncoder.encode("Passer123!"))
                .role(Role.ROLE_USER)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .otpAttempts(3)
                .resetOtpAttempts(3)
                .failedLoginAttempts(5)
                .lockedUntil(LocalDateTime.now().plusMinutes(15))
                .build());

        rateLimitEntryRepository.save(RateLimitEntry.builder()
                .bucketKey("otp:send:phone:" + phone)
                .requestCount(5)
                .windowStart(LocalDateTime.now())
                .blockedUntil(LocalDateTime.now().plusMinutes(30))
                .updatedAt(LocalDateTime.now())
                .build());

        rateLimitEntryRepository.save(RateLimitEntry.builder()
                .bucketKey("auth:login:id:" + phone)
                .requestCount(10)
                .windowStart(LocalDateTime.now())
                .blockedUntil(LocalDateTime.now().plusMinutes(10))
                .updatedAt(LocalDateTime.now())
                .build());

        mockMvc.perform(post("/api/admin/maintenance/users/" + blockedUser.getId() + "/unblock")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.otpBlocked").value(false))
                .andExpect(jsonPath("$.data.loginLocked").value(false))
                .andExpect(jsonPath("$.data.rateLimited").value(false));

        User reloaded = userRepository.findById(blockedUser.getId()).orElseThrow();
        assertThat(reloaded.getOtpAttempts()).isZero();
        assertThat(reloaded.getResetOtpAttempts()).isZero();
        assertThat(reloaded.getFailedLoginAttempts()).isZero();
        assertThat(reloaded.getLockedUntil()).isNull();
        assertThat(rateLimitEntryRepository.findByBucketKey("otp:send:phone:" + phone)).isEmpty();
        assertThat(rateLimitEntryRepository.findByBucketKey("auth:login:id:" + phone)).isEmpty();

        // L'utilisateur peut à nouveau s'authentifier immédiatement
        mockMvc.perform(post("/api/auth/login")
                        .header("Origin", "http://localhost:5173")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"" + phone + "\",\"password\":\"Passer123!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.token").isNotEmpty());

        assertThat(adminActionLogRepository.findTop20ByOrderByCreatedAtDesc())
                .anyMatch(l -> "MAINTENANCE_UNBLOCK_USER".equals(l.getActionType())
                        && String.valueOf(blockedUser.getId()).equals(l.getTargetId()));
    }

    @Test
    @DisplayName("Déconnexion forcée d'un utilisateur révoque toutes ses sessions (refresh + access JWT) et journalise")
    void forceLogoutUser_revokesRefreshTokensAndExistingAccessJwt() throws Exception {
        String phone = TestPhoneGenerator.nextPhone("+22177");
        User target = userRepository.save(User.builder()
                .phone(phone)
                .firstName("Session")
                .lastName("Active")
                .password(passwordEncoder.encode("Passer123!"))
                .role(Role.ROLE_USER)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .build());

        String accessJwt = jwtUtil.generateToken(target, target.getId(), target.getRole().name(), target.getFullName());
        String refresh1 = refreshTokenService.createRefreshToken(target);
        String refresh2 = refreshTokenService.createRefreshToken(target);

        // Avant déconnexion forcée : l'access JWT est valide
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + accessJwt))
                .andExpect(status().isOk());

        // Déconnexion forcée depuis l'espace mainteneur
        mockMvc.perform(post("/api/admin/maintenance/users/" + target.getId() + "/force-logout")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.revokedRefreshTokens").value(2))
                .andExpect(jsonPath("$.data.newTokenVersion").value(1));

        // 1. L'access JWT existant est immédiatement rejeté (401)
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + accessJwt))
                .andExpect(status().isUnauthorized());

        // 2. Tous les refresh tokens sont révoqués
        assertThat(refreshTokenRepository.findByTokenHash(sha256(refresh1)).orElseThrow().getRevoked()).isTrue();
        assertThat(refreshTokenRepository.findByTokenHash(sha256(refresh2)).orElseThrow().getRevoked()).isTrue();

        mockMvc.perform(post("/api/auth/refresh")
                        .header("Origin", "http://localhost:5173")
                        .cookie(new Cookie("revibeflip_refresh_token", refresh1)))
                .andExpect(status().isBadRequest());

        // 3. Une nouvelle connexion reste possible avec le nouveau tokenVersion
        mockMvc.perform(post("/api/auth/login")
                        .header("Origin", "http://localhost:5173")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"" + phone + "\",\"password\":\"Passer123!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.token").isNotEmpty());

        assertThat(adminActionLogRepository.findTop20ByOrderByCreatedAtDesc())
                .anyMatch(l -> "MAINTENANCE_FORCE_LOGOUT".equals(l.getActionType())
                        && String.valueOf(target.getId()).equals(l.getTargetId()));
    }

    @Test
    @DisplayName("Capture et effacement des erreurs système dans l'interface mainteneur")
    void systemErrorsAreExposedInOverviewAndCleared() throws Exception {
        systemErrorTracker.recordError("TEST_INCIDENT", "IntegrationTest", "Erreur simulée de test", "TRK-TEST-1");

        mockMvc.perform(get("/api/admin/maintenance/overview")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.recentErrors[0].category").value("TEST_INCIDENT"))
                .andExpect(jsonPath("$.data.recentErrors[0].trackingId").value("TRK-TEST-1"));

        mockMvc.perform(post("/api/admin/maintenance/errors/clear")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        assertThat(systemErrorTracker.getRecentErrors()).isEmpty();
    }

    private String sha256(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
