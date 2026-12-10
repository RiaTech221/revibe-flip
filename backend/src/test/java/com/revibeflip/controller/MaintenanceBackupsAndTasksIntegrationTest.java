package com.revibeflip.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.BackupAndTaskDtos.RestoreBackupRequest;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.*;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.repository.*;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.service.AppTextTemplateService;
import com.revibeflip.service.ScheduledTaskTrackerService;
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
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@TestPropertySource(properties = {
        "revibeflip.backup.dir=target/test-backups",
        "spring.datasource.url=jdbc:h2:mem:revibeflip_backups_test_db;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE;NON_KEYWORDS=USER"
})
class MaintenanceBackupsAndTasksIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private PlatformSettingRepository platformSettingRepository;
    @Autowired private MaintenanceBackupRepository backupRepository;
    @Autowired private AdminActionLogRepository adminActionLogRepository;
    @Autowired private ScheduledTaskTrackerService trackerService;
    @Autowired private AppTextTemplateService appTextTemplateService;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;

    @MockitoBean private PaymentGateway paymentGateway;

    private String adminToken;
    private String collabToken;
    private String userToken;
    private User seller;

    @BeforeEach
    void setUp() {
        backupRepository.deleteAll();
        appTextTemplateService.evictCache();

        User admin = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .firstName("Mainteneur")
                .lastName("Backup")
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

        seller = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22176"))
                .firstName("Vendeur")
                .lastName("Test")
                .password(passwordEncoder.encode("Passer123!"))
                .role(Role.ROLE_USER)
                .status(AccountStatus.ACTIVE)
                .isVerified(true)
                .build());
        userToken = jwtUtil.generateToken(seller, seller.getId(), seller.getRole().name(), seller.getFullName());
    }

    @Test
    @DisplayName("Accès réservé : collaborateur et utilisateur ordinaire reçoivent 403 Forbidden")
    void nonMaintainerGets403OnBackupAndTaskEndpoints() throws Exception {
        mockMvc.perform(get("/api/admin/maintenance/backups")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/maintenance/backups")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/maintenance/scheduled-tasks")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/maintenance/scheduled-tasks/CLEANUP_EXPIRED_OTPS/run")
                        .header("Authorization", "Bearer " + collabToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Sauvegarder maintenant crée une sauvegarde listée avec sa date et exige une double confirmation pour restaurer")
    void createBackupAppearsInListAndRestoreRequiresDoubleConfirmation() throws Exception {
        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc()
                .orElseGet(() -> platformSettingRepository.save(PlatformSetting.builder().build()));
        String originalSupportEmail = setting.getSupportEmail();

        // 1. Cliquer sur « Sauvegarder maintenant »
        MvcResult createRes = mockMvc.perform(post("/api/admin/maintenance/backups")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.backupCode").isNotEmpty())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"))
                .andExpect(jsonPath("$.data.createdAt").isNotEmpty())
                .andExpect(jsonPath("$.data.sizeBytes").isNumber())
                .andReturn();

        Long backupId = objectMapper.readTree(createRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        // 2. La sauvegarde apparaît immédiatement dans la liste avec sa date
        mockMvc.perform(get("/api/admin/maintenance/backups")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(backupId))
                .andExpect(jsonPath("$.data[0].createdAt").isNotEmpty());

        // Modifier un paramètre après la sauvegarde
        setting.setSupportEmail("modifie-apres-backup@revibeflip.com");
        platformSettingRepository.save(setting);

        // 3. Sans double confirmation -> rejeté (400 Bad Request)
        RestoreBackupRequest singleConfirmOnly = RestoreBackupRequest.builder()
                .confirmPrimary(true)
                .confirmSecondary(false)
                .confirmationText("RESTAURER")
                .build();

        mockMvc.perform(post("/api/admin/maintenance/backups/" + backupId + "/restore")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(singleConfirmOnly)))
                .andExpect(status().isBadRequest());

        RestoreBackupRequest wrongWord = RestoreBackupRequest.builder()
                .confirmPrimary(true)
                .confirmSecondary(true)
                .confirmationText("OUI")
                .build();

        mockMvc.perform(post("/api/admin/maintenance/backups/" + backupId + "/restore")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(wrongWord)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("RESTAURER")));

        // Paramètre toujours modifié tant que la double confirmation n'a pas été validée
        assertThat(platformSettingRepository.findFirstByOrderByIdAsc().orElseThrow().getSupportEmail())
                .isEqualTo("modifie-apres-backup@revibeflip.com");

        // 4. Avec double confirmation valide -> restauration réussie
        RestoreBackupRequest validDoubleConfirm = RestoreBackupRequest.builder()
                .confirmPrimary(true)
                .confirmSecondary(true)
                .confirmationText("RESTAURER")
                .build();

        mockMvc.perform(post("/api/admin/maintenance/backups/" + backupId + "/restore")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(validDoubleConfirm)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.settingsRestored").value(true));

        assertThat(platformSettingRepository.findFirstByOrderByIdAsc().orElseThrow().getSupportEmail())
                .isEqualTo(originalSupportEmail);

        assertThat(adminActionLogRepository.findTop20ByOrderByCreatedAtDesc())
                .anyMatch(l -> "MAINTENANCE_BACKUP_CREATE".equals(l.getActionType()))
                .anyMatch(l -> "MAINTENANCE_BACKUP_RESTORE".equals(l.getActionType()));
    }

    @Test
    @DisplayName("Tâches planifiées : affichage du planning, exécution suppression OTP expirés et anciens brouillons avec dernier résultat")
    void scheduledTasksShowPlanningAndExecuteOtpAndDraftCleanups() throws Exception {
        // 1. Préparer un code OTP expiré et un OTP encore valide
        User userExpiredOtp = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .firstName("Expired")
                .lastName("Otp")
                .role(Role.ROLE_USER)
                .status(AccountStatus.PENDING_OTP)
                .isVerified(false)
                .otpCode("hashed-expired")
                .otpExpiresAt(LocalDateTime.now().minusMinutes(30))
                .otpAttempts(2)
                .build());

        User userValidOtp = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .firstName("Valid")
                .lastName("Otp")
                .role(Role.ROLE_USER)
                .status(AccountStatus.PENDING_OTP)
                .isVerified(false)
                .otpCode("hashed-valid")
                .otpExpiresAt(LocalDateTime.now().plusMinutes(10))
                .otpAttempts(0)
                .build());

        // 2. Préparer un ancien brouillon (> 30 jours) et un brouillon récent
        Category cat = categoryRepository.findAll().stream().findFirst().orElseGet(() ->
                categoryRepository.save(Category.builder().name("Divers").slug("divers").build())
        );

        Product oldDraft = productRepository.save(Product.builder()
                .title("Ancien brouillon oublié")
                .price(BigDecimal.valueOf(5000))
                .status(ProductStatus.DRAFT)
                .seller(seller)
                .category(cat)
                .createdAt(LocalDateTime.now().minusDays(45))
                .updatedAt(LocalDateTime.now().minusDays(45))
                .build());
        assertThat(oldDraft.getUpdatedAt()).isBefore(LocalDateTime.now().minusDays(30));

        Product recentDraft = productRepository.save(Product.builder()
                .title("Brouillon récent")
                .price(BigDecimal.valueOf(7500))
                .status(ProductStatus.DRAFT)
                .seller(seller)
                .category(cat)
                .createdAt(LocalDateTime.now().minusDays(2))
                .updatedAt(LocalDateTime.now().minusDays(2))
                .build());

        // 3. Ouvrir les tâches planifiées -> planning visible
        mockMvc.perform(get("/api/admin/maintenance/scheduled-tasks")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].taskKey", hasItem("CLEANUP_EXPIRED_OTPS")))
                .andExpect(jsonPath("$.data[*].taskKey", hasItem("CLEANUP_OLD_DRAFTS")))
                .andExpect(jsonPath("$.data[*].scheduleLabel", hasItem("Toutes les 30 minutes")))
                .andExpect(jsonPath("$.data[*].scheduleLabel", hasItem("Tous les jours à 03h30")));

        // 4. Exécuter le nettoyage des OTP expirés et vérifier le dernier résultat
        mockMvc.perform(post("/api/admin/maintenance/scheduled-tasks/CLEANUP_EXPIRED_OTPS/run")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.lastStatus").value("SUCCESS"))
                .andExpect(jsonPath("$.data.lastResultMessage").value(containsString("code(s) OTP")));

        User reloadedExpired = userRepository.findById(userExpiredOtp.getId()).orElseThrow();
        User reloadedValid = userRepository.findById(userValidOtp.getId()).orElseThrow();
        assertThat(reloadedExpired.getOtpCode()).isNull();
        assertThat(reloadedExpired.getOtpExpiresAt()).isNull();
        assertThat(reloadedValid.getOtpCode()).isEqualTo("hashed-valid");

        // 5. Exécuter le nettoyage des anciens brouillons et vérifier le dernier résultat
        mockMvc.perform(post("/api/admin/maintenance/scheduled-tasks/CLEANUP_OLD_DRAFTS/run")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.lastStatus").value("SUCCESS"))
                .andExpect(jsonPath("$.data.lastResultMessage").value(containsString("brouillon(s)")));

        assertThat(productRepository.findById(oldDraft.getId())).isEmpty();
        assertThat(productRepository.findById(recentDraft.getId())).isPresent();

        // 6. Vérifier que GET /scheduled-tasks remonte bien les derniers résultats persistés
        mockMvc.perform(get("/api/admin/maintenance/scheduled-tasks")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.taskKey=='CLEANUP_EXPIRED_OTPS')].lastStatus", hasItem("SUCCESS")))
                .andExpect(jsonPath("$.data[?(@.taskKey=='CLEANUP_OLD_DRAFTS')].lastStatus", hasItem("SUCCESS")));
    }
}
