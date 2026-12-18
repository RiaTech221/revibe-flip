package com.revibeflip.controller;

import com.revibeflip.dto.ApiResponse;
import com.revibeflip.dto.BackupAndTaskDtos.*;
import com.revibeflip.dto.ContactMaskingDtos.*;
import com.revibeflip.dto.FaqItemDto;
import com.revibeflip.dto.FaqItemRequest;
import com.revibeflip.dto.MaintainerAlertDtos.*;
import com.revibeflip.dto.MaintenanceDtos.*;
import com.revibeflip.dto.OtpSmsDtos.*;
import com.revibeflip.dto.PlatformHealthDtos.*;
import com.revibeflip.dto.TextTemplateDtos.*;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.TextTemplateCategory;
import com.revibeflip.service.AppTextTemplateService;
import com.revibeflip.service.BackupService;
import com.revibeflip.service.ContactMaskingBotService;
import com.revibeflip.service.FaqService;
import com.revibeflip.service.MaintainerAlertService;
import com.revibeflip.service.MaintenanceCleanupService;
import com.revibeflip.service.MaintenanceService;
import com.revibeflip.service.OtpSmsConfigService;
import com.revibeflip.service.PlatformHealthService;
import com.revibeflip.service.ScheduledTaskTrackerService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * Contrôleur REST dédié à l'espace Mainteneur (résolution des situations bloquées et diagnostic).
 * Strictement réservé à ROLE_ADMIN.
 */
@RestController
@RequestMapping({"/api/admin/maintenance", "/api/v1/admin/maintenance"})
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Maintenance & Incidents", description = "Récupération des virements bloqués, déblocage OTP/débit, révocation des sessions et erreurs système")
@SecurityRequirement(name = "bearerAuth")
public class AdminMaintenanceController {

    private final MaintenanceService maintenanceService;
    private final OtpSmsConfigService otpSmsConfigService;
    private final MaintainerAlertService maintainerAlertService;
    private final AppTextTemplateService appTextTemplateService;
    private final FaqService faqService;
    private final BackupService backupService;
    private final ScheduledTaskTrackerService scheduledTaskTrackerService;
    private final MaintenanceCleanupService maintenanceCleanupService;
    private final PlatformHealthService platformHealthService;
    private final ContactMaskingBotService contactMaskingBotService;

    @GetMapping("/health")
    @Operation(summary = "Tableau de bord de santé de la plateforme (API, BDD, SMS, PayTech, Cloudinary, WebSocket) et version déployée")
    public ResponseEntity<ApiResponse<PlatformHealthDashboardDto>> getPlatformHealthDashboard() {
        return ResponseEntity.ok(ApiResponse.ok(platformHealthService.getHealthDashboard()));
    }

    @GetMapping("/health/services/{serviceKey}")
    @Operation(summary = "Consulter la santé d'un service spécifique (API, DATABASE, SMS, PAYTECH, CLOUDINARY, WEBSOCKET)")
    public ResponseEntity<ApiResponse<ServiceHealthDto>> getServiceHealth(
            @PathVariable String serviceKey
    ) {
        return ResponseEntity.ok(ApiResponse.ok(platformHealthService.getServiceHealth(serviceKey)));
    }

    @PostMapping("/health/services/{serviceKey}/test")
    @Operation(summary = "Lancer un test actif de santé pour un service spécifique")
    public ResponseEntity<ApiResponse<ServiceHealthDto>> testServiceHealth(
            @PathVariable String serviceKey,
            @AuthenticationPrincipal User admin
    ) {
        ServiceHealthDto result = platformHealthService.testService(serviceKey, admin);
        return ResponseEntity.ok(ApiResponse.ok(
                result,
                "Test " + result.getLabel() + " : " + result.getStatusLabel() + " — " + result.getSummary()
        ));
    }

    @PostMapping("/health/test-all")
    @Operation(summary = "Tester activement l'ensemble des services de la plateforme")
    public ResponseEntity<ApiResponse<PlatformHealthDashboardDto>> testAllServicesHealth(
            @AuthenticationPrincipal User admin
    ) {
        PlatformHealthDashboardDto result = platformHealthService.testAllServices(admin);
        return ResponseEntity.ok(ApiResponse.ok(
                result,
                "Test global exécuté : " + result.getOverallLabel()
        ));
    }

    @GetMapping("/overview")
    @Operation(summary = "Vue d'ensemble maintenance : incidents, blocages, sessions actives et erreurs capturées")
    public ResponseEntity<ApiResponse<MaintenanceOverviewDto>> getOverview(
            @RequestParam(required = false) String query
    ) {
        return ResponseEntity.ok(ApiResponse.ok(maintenanceService.getOverview(query)));
    }

    @PostMapping("/payouts/{orderId}/retry")
    @Operation(summary = "Relancer une libération de fonds bloquée (sans doublon)")
    public ResponseEntity<ApiResponse<PayoutRetryResultDto>> retryBlockedPayout(
            @PathVariable Long orderId,
            @AuthenticationPrincipal User admin
    ) {
        PayoutRetryResultDto result = maintenanceService.retryBlockedPayout(orderId, admin);
        return ResponseEntity.ok(ApiResponse.ok(result, result.getMessage()));
    }

    @PostMapping("/users/{userId}/unblock")
    @Operation(summary = "Débloquer un utilisateur bloqué par le code OTP, le verrou de connexion ou la limite de débit")
    public ResponseEntity<ApiResponse<MaintenanceUserDto>> unblockUser(
            @PathVariable Long userId,
            @RequestBody(required = false) UnblockUserRequest request,
            @AuthenticationPrincipal User admin
    ) {
        String ip = request != null ? request.getIpAddress() : null;
        MaintenanceUserDto updated = maintenanceService.unblockUserOtpAndRateLimit(userId, ip, admin);
        return ResponseEntity.ok(ApiResponse.ok(updated, "Utilisateur débloqué avec succès (OTP, connexion et limite de débit réinitialisés)."));
    }

    @DeleteMapping("/rate-limits/{entryId}")
    @Operation(summary = "Lever une entrée spécifique de limitation de débit (IP ou identifiant)")
    public ResponseEntity<ApiResponse<Void>> unblockRateLimitEntry(
            @PathVariable Long entryId,
            @AuthenticationPrincipal User admin
    ) {
        maintenanceService.unblockRateLimitEntry(entryId, admin);
        return ResponseEntity.ok(ApiResponse.ok(null, "Limitation de débit levée avec succès."));
    }

    @PostMapping("/users/{userId}/force-logout")
    @Operation(summary = "Forcer la déconnexion d'un utilisateur et révoquer toutes ses sessions")
    public ResponseEntity<ApiResponse<ForceLogoutResultDto>> forceLogoutUser(
            @PathVariable Long userId,
            @AuthenticationPrincipal User admin
    ) {
        ForceLogoutResultDto result = maintenanceService.forceLogoutUser(userId, admin);
        return ResponseEntity.ok(ApiResponse.ok(result, result.getMessage()));
    }

    @PostMapping("/reconcile-payments")
    @Operation(summary = "Vérifier manuellement les paiements en attente auprès de PayTech")
    public ResponseEntity<ApiResponse<Void>> reconcilePendingPayments(
            @AuthenticationPrincipal User admin
    ) {
        maintenanceService.reconcilePendingPayments(admin);
        return ResponseEntity.ok(ApiResponse.ok(null, "Vérification des paiements en attente exécutée."));
    }

    @PostMapping("/errors/clear")
    @Operation(summary = "Vider la liste des erreurs système capturées")
    public ResponseEntity<ApiResponse<Void>> clearSystemErrors(
            @AuthenticationPrincipal User admin
    ) {
        maintenanceService.clearSystemErrors(admin);
        return ResponseEntity.ok(ApiResponse.ok(null, "Journal des erreurs système effacé."));
    }

    @GetMapping("/otp-sms")
    @Operation(summary = "Consulter la configuration OTP SMS active (INTECH ou TWILIO) sans exposer les secrets")
    public ResponseEntity<ApiResponse<OtpSmsConfigDto>> getOtpSmsConfig() {
        return ResponseEntity.ok(ApiResponse.ok(otpSmsConfigService.getPublicConfig()));
    }

    @PutMapping("/otp-sms")
    @Operation(summary = "Enregistrer les identifiants et activer le fournisseur OTP SMS (INTECH ou TWILIO)")
    public ResponseEntity<ApiResponse<OtpSmsConfigDto>> updateOtpSmsConfig(
            @Valid @RequestBody UpdateOtpSmsConfigRequest request,
            @AuthenticationPrincipal User admin
    ) {
        OtpSmsConfigDto updated = otpSmsConfigService.updateConfig(request, admin);
        return ResponseEntity.ok(ApiResponse.ok(
                updated,
                "Fournisseur OTP SMS actif mis à jour : " + updated.getActiveProvider().name() + "."
        ));
    }

    @PostMapping("/otp-sms/test")
    @Operation(summary = "Envoyer un SMS de test avec le fournisseur choisi (INTECH ou TWILIO)")
    public ResponseEntity<ApiResponse<SendTestSmsResultDto>> sendTestOtpSms(
            @Valid @RequestBody SendTestSmsRequest request,
            @AuthenticationPrincipal User admin
    ) {
        SendTestSmsResultDto result = otpSmsConfigService.sendTestSms(request, admin);
        return ResponseEntity.ok(ApiResponse.ok(result, result.getMessage()));
    }

    @GetMapping("/logs")
    @Operation(summary = "Consulter et filtrer les erreurs récentes (date, niveau, catégorie, identifiant de suivi)")
    public ResponseEntity<ApiResponse<List<SystemErrorDto>>> getErrorLogs(
            @RequestParam(required = false) String level,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String query,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        return ResponseEntity.ok(ApiResponse.ok(maintenanceService.getFilteredErrors(level, category, query, from, to)));
    }

    @GetMapping("/alerts")
    @Operation(summary = "Consulter l'historique des alertes mainteneur (service down / échecs paiements)")
    public ResponseEntity<ApiResponse<List<AlertEventDto>>> getAlerts() {
        return ResponseEntity.ok(ApiResponse.ok(maintainerAlertService.getRecentAlerts()));
    }

    @GetMapping("/alerts/config")
    @Operation(summary = "Consulter la configuration des alertes mainteneur (Email / SMS et seuils)")
    public ResponseEntity<ApiResponse<AlertConfigDto>> getAlertConfig() {
        return ResponseEntity.ok(ApiResponse.ok(maintainerAlertService.getConfigDto()));
    }

    @PutMapping("/alerts/config")
    @Operation(summary = "Mettre à jour la configuration des alertes mainteneur (Email / SMS et seuils)")
    public ResponseEntity<ApiResponse<AlertConfigDto>> updateAlertConfig(
            @Valid @RequestBody UpdateAlertConfigRequest request,
            @AuthenticationPrincipal User admin
    ) {
        AlertConfigDto updated = maintainerAlertService.updateConfig(request, admin);
        return ResponseEntity.ok(ApiResponse.ok(updated, "Configuration des alertes mainteneur enregistrée."));
    }

    @PostMapping("/alerts/test")
    @Operation(summary = "Envoyer une alerte de test par Email ou SMS au Mainteneur")
    public ResponseEntity<ApiResponse<AlertEventDto>> sendTestAlert(
            @Valid @RequestBody(required = false) SendTestAlertRequest request,
            @AuthenticationPrincipal User admin
    ) {
        AlertEventDto sent = maintainerAlertService.sendTestAlert(request, admin);
        return ResponseEntity.ok(ApiResponse.ok(sent, "Alerte de test exécutée (" + sent.getDeliveryStatus() + ")."));
    }

    @PostMapping("/alerts/health-check")
    @Operation(summary = "Exécuter immédiatement la sonde de disponibilité des services")
    public ResponseEntity<ApiResponse<Map<String, Object>>> runHealthCheck() {
        boolean dbOk = maintainerAlertService.evaluateDatabaseHealth();
        return ResponseEntity.ok(ApiResponse.ok(Map.of("databaseOk", dbOk)));
    }

    // --- MODÈLES DE TEXTES & MESSAGES (OTP SMS, NOTIFICATIONS, PAGES D'AIDE) ---

    @GetMapping("/templates")
    @Operation(summary = "Lister les modèles de textes éditables (SMS OTP, notifications, pages d'aide)")
    public ResponseEntity<ApiResponse<List<AppTextTemplateDto>>> getTextTemplates(
            @RequestParam(required = false) TextTemplateCategory category
    ) {
        return ResponseEntity.ok(ApiResponse.ok(appTextTemplateService.getAllTemplates(category)));
    }

    @PutMapping("/templates/{templateKey}")
    @Operation(summary = "Modifier un modèle de texte (effet immédiat et création d'une nouvelle version)")
    public ResponseEntity<ApiResponse<AppTextTemplateDto>> updateTextTemplate(
            @PathVariable String templateKey,
            @Valid @RequestBody UpdateAppTextTemplateRequest request,
            @AuthenticationPrincipal User admin
    ) {
        AppTextTemplateDto updated = appTextTemplateService.updateTemplate(templateKey, request, admin);
        return ResponseEntity.ok(ApiResponse.ok(
                updated,
                "Modèle mis à jour (version " + updated.getCurrentVersion() + ") et appliqué immédiatement."
        ));
    }

    @GetMapping("/templates/{templateKey}/versions")
    @Operation(summary = "Consulter l'historique des versions d'un modèle de texte")
    public ResponseEntity<ApiResponse<List<AppTextTemplateVersionDto>>> getTextTemplateVersions(
            @PathVariable String templateKey
    ) {
        return ResponseEntity.ok(ApiResponse.ok(appTextTemplateService.getTemplateVersions(templateKey)));
    }

    @PostMapping("/templates/{templateKey}/versions/{versionNumber}/restore")
    @Operation(summary = "Revenir à une version précédente d'un modèle de texte (effet immédiat)")
    public ResponseEntity<ApiResponse<AppTextTemplateDto>> restoreTextTemplateVersion(
            @PathVariable String templateKey,
            @PathVariable Integer versionNumber,
            @AuthenticationPrincipal User admin
    ) {
        AppTextTemplateDto restored = appTextTemplateService.restoreTemplateVersion(templateKey, versionNumber, admin);
        return ResponseEntity.ok(ApiResponse.ok(
                restored,
                "Version " + versionNumber + " restaurée avec succès (active immédiatement)."
        ));
    }

    @GetMapping("/faq")
    @Operation(summary = "Lister toutes les questions FAQ depuis l'espace Maintenance")
    public ResponseEntity<ApiResponse<List<FaqItemDto>>> getMaintenanceFaq() {
        return ResponseEntity.ok(ApiResponse.ok(faqService.adminGetAllFaqItems()));
    }

    @PostMapping("/faq")
    @Operation(summary = "Créer une question FAQ depuis l'espace Maintenance")
    public ResponseEntity<ApiResponse<FaqItemDto>> createMaintenanceFaq(
            @Valid @RequestBody FaqItemRequest request,
            @AuthenticationPrincipal User admin
    ) {
        return ResponseEntity.ok(ApiResponse.ok(
                faqService.adminCreateFaqItem(request, admin),
                "Question FAQ ajoutée avec succès."
        ));
    }

    @PutMapping("/faq/{id}")
    @Operation(summary = "Modifier une question FAQ depuis l'espace Maintenance (crée une nouvelle version)")
    public ResponseEntity<ApiResponse<FaqItemDto>> updateMaintenanceFaq(
            @PathVariable Long id,
            @Valid @RequestBody FaqItemRequest request,
            @AuthenticationPrincipal User admin
    ) {
        return ResponseEntity.ok(ApiResponse.ok(
                faqService.adminUpdateFaqItem(id, request, admin),
                "Question FAQ mise à jour et publiée immédiatement."
        ));
    }

    @GetMapping("/faq/{id}/versions")
    @Operation(summary = "Consulter l'historique des versions d'une question FAQ")
    public ResponseEntity<ApiResponse<List<FaqItemVersionDto>>> getMaintenanceFaqVersions(
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(ApiResponse.ok(faqService.adminGetFaqVersions(id)));
    }

    @PostMapping("/faq/{id}/versions/{versionNumber}/restore")
    @Operation(summary = "Restaurer une version précédente d'une question FAQ")
    public ResponseEntity<ApiResponse<FaqItemDto>> restoreMaintenanceFaqVersion(
            @PathVariable Long id,
            @PathVariable Integer versionNumber,
            @AuthenticationPrincipal User admin
    ) {
        return ResponseEntity.ok(ApiResponse.ok(
                faqService.adminRestoreFaqVersion(id, versionNumber, admin),
                "Version " + versionNumber + " de la FAQ restaurée avec succès."
        ));
    }

    // --- SAUVEGARDES, RESTAURATION (DOUBLE CONFIRMATION) & TÂCHES PLANIFIÉES ---

    @GetMapping("/backups")
    @Operation(summary = "Lister toutes les sauvegardes disponibles avec date et résumé")
    public ResponseEntity<ApiResponse<List<MaintenanceBackupDto>>> listBackups() {
        return ResponseEntity.ok(ApiResponse.ok(backupService.listBackups()));
    }

    @PostMapping("/backups")
    @Operation(summary = "Lancer immédiatement une sauvegarde manuelle (Sauvegarder maintenant)")
    public ResponseEntity<ApiResponse<MaintenanceBackupDto>> createBackupNow(
            @AuthenticationPrincipal User admin
    ) {
        MaintenanceBackupDto created = backupService.createBackup("MANUAL", admin);
        return ResponseEntity.ok(ApiResponse.ok(
                created,
                "Sauvegarde " + created.getBackupCode() + " créée avec succès."
        ));
    }

    @PostMapping("/backups/{backupId}/restore")
    @Operation(summary = "Restaurer une sauvegarde (double confirmation obligatoire)")
    public ResponseEntity<ApiResponse<RestoreBackupResultDto>> restoreBackup(
            @PathVariable Long backupId,
            @Valid @RequestBody RestoreBackupRequest request,
            @AuthenticationPrincipal User admin
    ) {
        RestoreBackupResultDto result = backupService.restoreBackup(backupId, request, admin);
        return ResponseEntity.ok(ApiResponse.ok(result, result.getMessage()));
    }

    @GetMapping("/scheduled-tasks")
    @Operation(summary = "Consulter le planning et le dernier résultat de chaque tâche automatique")
    public ResponseEntity<ApiResponse<List<ScheduledTaskStatusDto>>> listScheduledTasks() {
        return ResponseEntity.ok(ApiResponse.ok(scheduledTaskTrackerService.getAllTasks()));
    }

    @PostMapping("/scheduled-tasks/{taskKey}/run")
    @Operation(summary = "Exécuter immédiatement une tâche planifiée (nettoyage OTP, brouillons, sauvegarde, etc.)")
    public ResponseEntity<ApiResponse<ScheduledTaskStatusDto>> runScheduledTaskNow(
            @PathVariable String taskKey,
            @AuthenticationPrincipal User admin
    ) {
        ScheduledTaskStatusDto result = maintenanceCleanupService.runTaskManually(taskKey, admin);
        return ResponseEntity.ok(ApiResponse.ok(
                result,
                "Tâche « " + result.getLabel() + " » exécutée (" + result.getLastStatus() + ")."
        ));
    }

    // --- BOT DE DÉTECTION ET MASQUAGE DES COORDONNÉES EN MESSAGERIE ---

    @GetMapping("/contact-bot")
    @Operation(summary = "État et journal des détections du bot de masquage des coordonnées en messagerie")
    public ResponseEntity<ApiResponse<ContactBotOverviewDto>> getContactBotOverview(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String query
    ) {
        return ResponseEntity.ok(ApiResponse.ok(contactMaskingBotService.getMaintainerOverview(type, query)));
    }

    @PutMapping("/contact-bot/toggle")
    @Operation(summary = "Activer ou désactiver le bot de masquage des coordonnées dans la messagerie")
    public ResponseEntity<ApiResponse<ContactBotOverviewDto>> toggleContactBot(
            @RequestBody ToggleContactBotRequest request,
            @AuthenticationPrincipal User admin
    ) {
        ContactBotOverviewDto updated = contactMaskingBotService.setBotEnabled(request.isEnabled(), admin);
        return ResponseEntity.ok(ApiResponse.ok(
                updated,
                updated.isEnabled()
                        ? "Bot de masquage des coordonnées activé."
                        : "Bot de masquage des coordonnées désactivé."
        ));
    }
}
