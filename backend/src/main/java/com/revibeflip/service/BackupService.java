package com.revibeflip.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.BackupAndTaskDtos.*;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.FooterColumn;
import com.revibeflip.entity.enums.PageStatus;
import com.revibeflip.entity.enums.TextTemplateCategory;
import com.revibeflip.repository.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;

/**
 * Service de sauvegarde et restauration des données critiques depuis l'espace Maintenance.
 * Exporte un instantané JSON compressé (GZIP) et impose une double confirmation avant toute restauration.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class BackupService {

    private static final DateTimeFormatter CODE_FMT = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss");

    private final MaintenanceBackupRepository backupRepository;
    private final PlatformSettingRepository platformSettingRepository;
    private final CategoryRepository categoryRepository;
    private final CmsPageRepository cmsPageRepository;
    private final FaqItemRepository faqItemRepository;
    private final AppTextTemplateRepository textTemplateRepository;
    private final AppTextTemplateVersionRepository textTemplateVersionRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final MessageRepository messageRepository;
    private final ObjectMapper objectMapper;
    private final AdminService adminService;

    @Autowired(required = false)
    private AppTextTemplateService appTextTemplateService;

    @Autowired(required = false)
    private PlatformStatusService platformStatusService;

    @Value("${revibeflip.backup.dir:backups}")
    private String backupDir;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BackupSnapshotPayload {
        private String backupCode;
        private LocalDateTime createdAt;
        private Map<String, Long> stats;
        private PlatformSettingsSnapshot platformSettings;
        private List<CategorySnapshot> categories;
        private List<CmsPageSnapshot> cmsPages;
        private List<FaqSnapshot> faqItems;
        private List<TemplateSnapshotItem> textTemplates;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PlatformSettingsSnapshot {
        private BigDecimal commissionRate;
        private BigDecimal validationFeeRate;
        private String platformName;
        private String supportEmail;
        private String supportPhone;
        private String currency;
        private Integer offerValidityHours;
        private Integer reservationDurationHours;
        private String footerCatchphrase;
        private String footerCopyright;
        private String supportAddress;
        private String supportHours;
        private String socialInstagram;
        private String socialFacebook;
        private String socialTiktok;
        private String socialWhatsapp;
        private String socialX;
        private String socialYoutube;
        private String socialLinkedin;
        private Boolean announcementEnabled;
        private String announcementMessage;
        private String announcementLink;
        private LocalDateTime announcementStartDate;
        private LocalDateTime announcementEndDate;
        private String heroTitle;
        private String heroSubtitle;
        private String heroCtaText;
        private String heroCtaLink;
        private String heroImageUrl;
        private String logoLightBgUrl;
        private String logoDarkBgUrl;
        private Boolean maintenanceMode;
        private String maintenanceMessage;
        private Boolean registrationEnabled;
        private Boolean registrationOtpEnabled;
        private Boolean paymentEnabled;
        private Boolean listingPublicationEnabled;
        private Boolean messagingEnabled;
        private Boolean messageRetentionEnabled;
        private Integer messageRetentionDays;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CategorySnapshot {
        private String name;
        private String slug;
        private String icon;
        private String description;
        private Integer displayOrder;
        private Boolean active;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CmsPageSnapshot {
        private String slug;
        private String title;
        private String content;
        private PageStatus status;
        private Boolean showInFooter;
        private FooterColumn footerColumn;
        private Integer sortOrder;
        private Boolean isSystemPage;
        private String pdfUrl;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FaqSnapshot {
        private Long id;
        private String question;
        private String answer;
        private String category;
        private Integer sortOrder;
        private Boolean isPublished;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TemplateSnapshotItem {
        private String templateKey;
        private TextTemplateCategory category;
        private String label;
        private String description;
        private String title;
        private String body;
    }

    @Transactional(readOnly = true)
    public List<MaintenanceBackupDto> listBackups() {
        return backupRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public MaintenanceBackupDto createBackup(String triggerType, User admin) {
        LocalDateTime now = LocalDateTime.now();
        String suffix = UUID.randomUUID().toString().substring(0, 6).toUpperCase(Locale.ROOT);
        String backupCode = "BKP-" + CODE_FMT.format(now) + "-" + suffix;
        String fileName = "revibeflip-" + backupCode.toLowerCase(Locale.ROOT) + ".json.gz";

        long usersCount = userRepository.count();
        long productsCount = productRepository.count();
        long ordersCount = orderRepository.count();
        long paymentsCount = paymentRepository.count();
        long messagesCount = messageRepository.count();

        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc().orElse(null);
        List<Category> categories = categoryRepository.findAll();
        List<CmsPage> pages = cmsPageRepository.findAll();
        List<FaqItem> faqs = faqItemRepository.findAllByOrderBySortOrderAscIdAsc();
        List<AppTextTemplate> templates = textTemplateRepository.findAllByOrderByCategoryAscTemplateKeyAsc();

        Map<String, Long> stats = new LinkedHashMap<>();
        stats.put("users", usersCount);
        stats.put("products", productsCount);
        stats.put("orders", ordersCount);
        stats.put("payments", paymentsCount);
        stats.put("messages", messagesCount);
        stats.put("categories", (long) categories.size());
        stats.put("cmsPages", (long) pages.size());
        stats.put("faqItems", (long) faqs.size());
        stats.put("textTemplates", (long) templates.size());

        BackupSnapshotPayload payload = BackupSnapshotPayload.builder()
                .backupCode(backupCode)
                .createdAt(now)
                .stats(stats)
                .platformSettings(setting != null ? toSettingsSnapshot(setting) : null)
                .categories(categories.stream().map(c -> CategorySnapshot.builder()
                        .name(c.getName())
                        .slug(c.getSlug())
                        .icon(c.getIcon())
                        .description(c.getDescription())
                        .displayOrder(c.getDisplayOrder())
                        .active(c.getActive())
                        .build()).toList())
                .cmsPages(pages.stream().map(p -> CmsPageSnapshot.builder()
                        .slug(p.getSlug())
                        .title(p.getTitle())
                        .content(p.getContent())
                        .status(p.getStatus())
                        .showInFooter(p.getShowInFooter())
                        .footerColumn(p.getFooterColumn())
                        .sortOrder(p.getSortOrder())
                        .isSystemPage(p.getIsSystemPage())
                        .pdfUrl(p.getPdfUrl())
                        .build()).toList())
                .faqItems(faqs.stream().map(f -> FaqSnapshot.builder()
                        .id(f.getId())
                        .question(f.getQuestion())
                        .answer(f.getAnswer())
                        .category(f.getCategory())
                        .sortOrder(f.getSortOrder())
                        .isPublished(f.getIsPublished())
                        .build()).toList())
                .textTemplates(templates.stream().map(t -> TemplateSnapshotItem.builder()
                        .templateKey(t.getTemplateKey())
                        .category(t.getCategory())
                        .label(t.getLabel())
                        .description(t.getDescription())
                        .title(t.getTitle())
                        .body(t.getBody())
                        .build()).toList())
                .build();

        String summary = String.format(
                "%d utilisateurs, %d annonces, %d commandes, %d catégories, %d pages, %d FAQ, %d modèles",
                usersCount, productsCount, ordersCount, categories.size(), pages.size(), faqs.size(), templates.size()
        );

        long sizeBytes = 0L;
        String status = "COMPLETED";
        String errorMessage = null;

        try {
            Path target = resolveSafeBackupFile(fileName);
            Files.createDirectories(target.getParent());
            try (OutputStream fos = Files.newOutputStream(target);
                 GZIPOutputStream gzip = new GZIPOutputStream(fos)) {
                objectMapper.writeValue(gzip, payload);
            }
            sizeBytes = Files.size(target);
        } catch (Exception ex) {
            status = "FAILED";
            errorMessage = ex.getMessage();
            log.error("Échec lors de la création de la sauvegarde {}: {}", backupCode, ex.getMessage(), ex);
        }

        MaintenanceBackup record = backupRepository.save(MaintenanceBackup.builder()
                .backupCode(backupCode)
                .triggerType(triggerType != null ? triggerType : "MANUAL")
                .status(status)
                .fileName(fileName)
                .sizeBytes(sizeBytes)
                .recordSummary(summary)
                .errorMessage(errorMessage != null && errorMessage.length() > 490
                        ? errorMessage.substring(0, 490)
                        : errorMessage)
                .createdBy(admin)
                .createdAt(now)
                .build());

        if (admin != null) {
            adminService.logAdminAction(
                    admin,
                    "MAINTENANCE_BACKUP_CREATE",
                    "BACKUP",
                    backupCode,
                    "Sauvegarde " + status + " (" + summary + ")"
            );
        }

        if ("FAILED".equals(status)) {
            throw new IllegalStateException("La sauvegarde a échoué : " + errorMessage);
        }

        return toDto(record);
    }

    @Transactional
    public RestoreBackupResultDto restoreBackup(Long backupId, RestoreBackupRequest request, User admin) {
        if (request == null
                || !request.isConfirmPrimary()
                || !request.isConfirmSecondary()
                || request.getConfirmationText() == null
                || !"RESTAURER".equalsIgnoreCase(request.getConfirmationText().trim())) {
            throw new IllegalArgumentException(
                    "Double confirmation requise : cochez les deux validations et saisissez RESTAURER."
            );
        }

        MaintenanceBackup backup = backupRepository.findById(backupId)
                .orElseThrow(() -> new IllegalArgumentException("Sauvegarde introuvable."));

        if (!"COMPLETED".equalsIgnoreCase(backup.getStatus())) {
            throw new IllegalStateException("Impossible de restaurer une sauvegarde en échec.");
        }

        BackupSnapshotPayload payload;
        try {
            Path file = resolveSafeBackupFile(backup.getFileName());
            if (!Files.exists(file)) {
                throw new IllegalStateException("Fichier de sauvegarde introuvable sur le disque : " + backup.getFileName());
            }
            try (InputStream fis = Files.newInputStream(file);
                 GZIPInputStream gzip = new GZIPInputStream(fis)) {
                payload = objectMapper.readValue(gzip, BackupSnapshotPayload.class);
            }
        } catch (IOException ex) {
            throw new IllegalStateException("Impossible de lire le fichier de sauvegarde : " + ex.getMessage(), ex);
        }

        boolean settingsRestored = false;
        if (payload.getPlatformSettings() != null) {
            PlatformSetting targetSetting = platformSettingRepository.findFirstByOrderByIdAsc()
                    .orElseGet(PlatformSetting::new);
            applySettingsSnapshot(targetSetting, payload.getPlatformSettings(), admin);
            platformSettingRepository.save(targetSetting);
            settingsRestored = true;
            if (platformStatusService != null) {
                platformStatusService.evictCache();
            }
        }

        int restoredCategories = 0;
        if (payload.getCategories() != null) {
            for (CategorySnapshot cs : payload.getCategories()) {
                Category cat = categoryRepository.findBySlug(cs.getSlug()).orElseGet(Category::new);
                cat.setName(cs.getName());
                cat.setSlug(cs.getSlug());
                cat.setIcon(cs.getIcon());
                cat.setDescription(cs.getDescription());
                cat.setDisplayOrder(cs.getDisplayOrder() != null ? cs.getDisplayOrder() : 0);
                cat.setActive(cs.getActive() != null ? cs.getActive() : true);
                categoryRepository.save(cat);
                restoredCategories++;
            }
        }

        int restoredPages = 0;
        if (payload.getCmsPages() != null) {
            for (CmsPageSnapshot ps : payload.getCmsPages()) {
                CmsPage page = cmsPageRepository.findBySlug(ps.getSlug()).orElseGet(CmsPage::new);
                page.setSlug(ps.getSlug());
                page.setTitle(ps.getTitle());
                page.setContent(ps.getContent());
                page.setStatus(ps.getStatus() != null ? ps.getStatus() : PageStatus.PUBLISHED);
                page.setShowInFooter(ps.getShowInFooter() != null ? ps.getShowInFooter() : true);
                page.setFooterColumn(ps.getFooterColumn() != null ? ps.getFooterColumn() : FooterColumn.HELP);
                page.setSortOrder(ps.getSortOrder() != null ? ps.getSortOrder() : 0);
                page.setIsSystemPage(ps.getIsSystemPage() != null ? ps.getIsSystemPage() : false);
                page.setPdfUrl(ps.getPdfUrl());
                page.setUpdatedBy(admin);
                page.setUpdatedAt(LocalDateTime.now());
                cmsPageRepository.save(page);
                restoredPages++;
            }
        }

        int restoredFaqs = 0;
        if (payload.getFaqItems() != null) {
            for (FaqSnapshot fs : payload.getFaqItems()) {
                FaqItem faq = (fs.getId() != null ? faqItemRepository.findById(fs.getId()) : Optional.<FaqItem>empty())
                        .orElseGet(FaqItem::new);
                faq.setQuestion(fs.getQuestion());
                faq.setAnswer(fs.getAnswer());
                faq.setCategory(fs.getCategory());
                faq.setSortOrder(fs.getSortOrder() != null ? fs.getSortOrder() : 0);
                faq.setIsPublished(fs.getIsPublished() != null ? fs.getIsPublished() : true);
                faq.setUpdatedAt(LocalDateTime.now());
                faqItemRepository.save(faq);
                restoredFaqs++;
            }
        }

        int restoredTemplates = 0;
        if (payload.getTextTemplates() != null) {
            for (TemplateSnapshotItem ts : payload.getTextTemplates()) {
                Optional<AppTextTemplate> existingOpt = textTemplateRepository.findByTemplateKey(ts.getTemplateKey());
                if (existingOpt.isPresent()) {
                    AppTextTemplate tpl = existingOpt.get();
                    int nextVersion = (tpl.getCurrentVersion() != null ? tpl.getCurrentVersion() : 1) + 1;
                    tpl.setTitle(ts.getTitle());
                    tpl.setBody(ts.getBody());
                    tpl.setCurrentVersion(nextVersion);
                    tpl.setUpdatedBy(admin);
                    tpl.setUpdatedAt(LocalDateTime.now());
                    AppTextTemplate saved = textTemplateRepository.save(tpl);

                    textTemplateVersionRepository.save(AppTextTemplateVersion.builder()
                            .template(saved)
                            .versionNumber(nextVersion)
                            .title(saved.getTitle())
                            .body(saved.getBody())
                            .changeSummary("Restauration depuis sauvegarde " + backup.getBackupCode())
                            .createdBy(admin)
                            .createdAt(LocalDateTime.now())
                            .build());
                    restoredTemplates++;
                }
            }
            if (appTextTemplateService != null) {
                appTextTemplateService.evictCache();
            }
        }

        LocalDateTime now = LocalDateTime.now();
        backup.setLastRestoredAt(now);
        backup.setLastRestoredBy(admin);
        backupRepository.save(backup);

        String message = String.format(
                "Sauvegarde %s restaurée (%d catégories, %d pages, %d FAQ, %d modèles).",
                backup.getBackupCode(), restoredCategories, restoredPages, restoredFaqs, restoredTemplates
        );

        if (admin != null) {
            adminService.logAdminAction(
                    admin,
                    "MAINTENANCE_BACKUP_RESTORE",
                    "BACKUP",
                    backup.getBackupCode(),
                    message
            );
        }

        return RestoreBackupResultDto.builder()
                .backupId(backup.getId())
                .backupCode(backup.getBackupCode())
                .restoredAt(now)
                .restoredCategories(restoredCategories)
                .restoredPages(restoredPages)
                .restoredFaqs(restoredFaqs)
                .restoredTemplates(restoredTemplates)
                .settingsRestored(settingsRestored)
                .message(message)
                .build();
    }

    private Path resolveSafeBackupFile(String fileName) {
        if (fileName == null || fileName.isBlank() || fileName.contains("..") || fileName.contains("/") || fileName.contains("\\")) {
            throw new IllegalArgumentException("Nom de fichier de sauvegarde invalide.");
        }
        Path root = Paths.get(backupDir).toAbsolutePath().normalize();
        Path resolved = root.resolve(fileName).normalize();
        if (!resolved.startsWith(root)) {
            throw new SecurityException("Chemin de sauvegarde non autorisé.");
        }
        return resolved;
    }

    private PlatformSettingsSnapshot toSettingsSnapshot(PlatformSetting s) {
        return PlatformSettingsSnapshot.builder()
                .commissionRate(s.getCommissionRate())
                .validationFeeRate(s.getValidationFeeRate())
                .platformName(s.getPlatformName())
                .supportEmail(s.getSupportEmail())
                .supportPhone(s.getSupportPhone())
                .currency(s.getCurrency())
                .offerValidityHours(s.getOfferValidityHours())
                .reservationDurationHours(s.getReservationDurationHours())
                .footerCatchphrase(s.getFooterCatchphrase())
                .footerCopyright(s.getFooterCopyright())
                .supportAddress(s.getSupportAddress())
                .supportHours(s.getSupportHours())
                .socialInstagram(s.getSocialInstagram())
                .socialFacebook(s.getSocialFacebook())
                .socialTiktok(s.getSocialTiktok())
                .socialWhatsapp(s.getSocialWhatsapp())
                .socialX(s.getSocialX())
                .socialYoutube(s.getSocialYoutube())
                .socialLinkedin(s.getSocialLinkedin())
                .announcementEnabled(s.getAnnouncementEnabled())
                .announcementMessage(s.getAnnouncementMessage())
                .announcementLink(s.getAnnouncementLink())
                .announcementStartDate(s.getAnnouncementStartDate())
                .announcementEndDate(s.getAnnouncementEndDate())
                .heroTitle(s.getHeroTitle())
                .heroSubtitle(s.getHeroSubtitle())
                .heroCtaText(s.getHeroCtaText())
                .heroCtaLink(s.getHeroCtaLink())
                .heroImageUrl(s.getHeroImageUrl())
                .logoLightBgUrl(s.getLogoLightBgUrl())
                .logoDarkBgUrl(s.getLogoDarkBgUrl())
                .maintenanceMode(s.getMaintenanceMode())
                .maintenanceMessage(s.getMaintenanceMessage())
                .registrationEnabled(s.getRegistrationEnabled())
                .registrationOtpEnabled(s.getRegistrationOtpEnabled())
                .paymentEnabled(s.getPaymentEnabled())
                .listingPublicationEnabled(s.getListingPublicationEnabled())
                .messagingEnabled(s.getMessagingEnabled())
                .messageRetentionEnabled(s.getMessageRetentionEnabled())
                .messageRetentionDays(s.getMessageRetentionDays())
                .build();
    }

    private void applySettingsSnapshot(PlatformSetting s, PlatformSettingsSnapshot snap, User admin) {
        if (snap.getCommissionRate() != null) s.setCommissionRate(snap.getCommissionRate());
        if (snap.getValidationFeeRate() != null) s.setValidationFeeRate(snap.getValidationFeeRate());
        if (snap.getPlatformName() != null) s.setPlatformName(snap.getPlatformName());
        if (snap.getSupportEmail() != null) s.setSupportEmail(snap.getSupportEmail());
        if (snap.getSupportPhone() != null) s.setSupportPhone(snap.getSupportPhone());
        if (snap.getCurrency() != null) s.setCurrency(snap.getCurrency());
        if (snap.getOfferValidityHours() != null) s.setOfferValidityHours(snap.getOfferValidityHours());
        if (snap.getReservationDurationHours() != null) s.setReservationDurationHours(snap.getReservationDurationHours());
        s.setFooterCatchphrase(snap.getFooterCatchphrase());
        s.setFooterCopyright(snap.getFooterCopyright());
        s.setSupportAddress(snap.getSupportAddress());
        s.setSupportHours(snap.getSupportHours());
        s.setSocialInstagram(snap.getSocialInstagram());
        s.setSocialFacebook(snap.getSocialFacebook());
        s.setSocialTiktok(snap.getSocialTiktok());
        s.setSocialWhatsapp(snap.getSocialWhatsapp());
        s.setSocialX(snap.getSocialX());
        s.setSocialYoutube(snap.getSocialYoutube());
        s.setSocialLinkedin(snap.getSocialLinkedin());
        if (snap.getAnnouncementEnabled() != null) s.setAnnouncementEnabled(snap.getAnnouncementEnabled());
        s.setAnnouncementMessage(snap.getAnnouncementMessage());
        s.setAnnouncementLink(snap.getAnnouncementLink());
        s.setAnnouncementStartDate(snap.getAnnouncementStartDate());
        s.setAnnouncementEndDate(snap.getAnnouncementEndDate());
        s.setHeroTitle(snap.getHeroTitle());
        s.setHeroSubtitle(snap.getHeroSubtitle());
        s.setHeroCtaText(snap.getHeroCtaText());
        s.setHeroCtaLink(snap.getHeroCtaLink());
        s.setHeroImageUrl(snap.getHeroImageUrl());
        s.setLogoLightBgUrl(snap.getLogoLightBgUrl());
        s.setLogoDarkBgUrl(snap.getLogoDarkBgUrl());
        if (snap.getMaintenanceMode() != null) s.setMaintenanceMode(snap.getMaintenanceMode());
        s.setMaintenanceMessage(snap.getMaintenanceMessage());
        if (snap.getRegistrationEnabled() != null) s.setRegistrationEnabled(snap.getRegistrationEnabled());
        if (snap.getRegistrationOtpEnabled() != null) s.setRegistrationOtpEnabled(snap.getRegistrationOtpEnabled());
        if (snap.getPaymentEnabled() != null) s.setPaymentEnabled(snap.getPaymentEnabled());
        if (snap.getListingPublicationEnabled() != null) s.setListingPublicationEnabled(snap.getListingPublicationEnabled());
        if (snap.getMessagingEnabled() != null) s.setMessagingEnabled(snap.getMessagingEnabled());
        if (snap.getMessageRetentionEnabled() != null) s.setMessageRetentionEnabled(snap.getMessageRetentionEnabled());
        if (snap.getMessageRetentionDays() != null) s.setMessageRetentionDays(snap.getMessageRetentionDays());
        s.setUpdatedBy(admin);
        s.setUpdatedAt(LocalDateTime.now());
    }

    private MaintenanceBackupDto toDto(MaintenanceBackup b) {
        return MaintenanceBackupDto.builder()
                .id(b.getId())
                .backupCode(b.getBackupCode())
                .triggerType(b.getTriggerType())
                .status(b.getStatus())
                .fileName(b.getFileName())
                .sizeBytes(b.getSizeBytes())
                .recordSummary(b.getRecordSummary())
                .errorMessage(b.getErrorMessage())
                .createdByName(b.getCreatedBy() != null ? b.getCreatedBy().getFullName() : "Système (planifié)")
                .createdAt(b.getCreatedAt())
                .lastRestoredAt(b.getLastRestoredAt())
                .lastRestoredByName(b.getLastRestoredBy() != null ? b.getLastRestoredBy().getFullName() : null)
                .build();
    }
}
