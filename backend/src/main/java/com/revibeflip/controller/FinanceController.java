package com.revibeflip.controller;

import com.revibeflip.dto.ApiResponse;
import com.revibeflip.dto.AdminPaymentDto;
import com.revibeflip.dto.PageResponseDto;
import com.revibeflip.dto.finance.FinanceDtos.*;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.*;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.security.PaginationValidator;
import com.revibeflip.service.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Contrôleur REST de l'espace Gestionnaire Financier & Supervision Financière Admin.
 * Strictement réservé aux rôles ROLE_FINANCIAL_MANAGER et ROLE_ADMIN.
 */
@RestController
@RequestMapping("/api/finance")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN', 'FINANCIAL_MANAGER')")
@Tag(name = "Finance Wave Business", description = "Gestion manuelle Wave, suivi des fonds, commissions, reversements, litiges, remboursements, journal et rapprochement")
public class FinanceController {

    private final FinanceDashboardService financeDashboardService;
    private final PaymentService paymentService;
    private final SellerPayoutService sellerPayoutService;
    private final DisputeService disputeService;
    private final RefundService refundService;
    private final FinancialJournalService financialJournalService;
    private final WaveReconciliationService waveReconciliationService;
    private final UserRepository userRepository;

    private User resolveUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new AccessDeniedException("Authentification requise.");
        }
        return userRepository.findByIdentifier(authentication.getName())
                .orElseThrow(() -> new AccessDeniedException("Utilisateur introuvable."));
    }

    @GetMapping("/dashboard")
    @Operation(summary = "Tableau de bord financier temps réel")
    public ResponseEntity<ApiResponse<FinanceDashboardDto>> getDashboard() {
        return ResponseEntity.ok(ApiResponse.ok(financeDashboardService.getDashboardSummary()));
    }

    @PutMapping("/wave-balance")
    @Operation(summary = "Mettre à jour le solde réel déclaré sur Wave Business")
    public ResponseEntity<ApiResponse<FinanceDashboardDto>> updateWaveBalance(
            @Valid @RequestBody UpdateWaveBalanceRequest request,
            Authentication authentication
    ) {
        User actor = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                financeDashboardService.updateWaveReportedBalance(request, actor),
                "Solde Wave Business enregistré."
        ));
    }

    @GetMapping("/funds-tracking")
    @Operation(summary = "Suivi comptable interne des fonds par commande")
    public ResponseEntity<ApiResponse<List<OrderFundTrackingDto>>> getFundsTracking(
            @RequestParam(required = false, defaultValue = "ALL") String stage
    ) {
        return ResponseEntity.ok(ApiResponse.ok(financeDashboardService.getOrderFundTracking(stage)));
    }

    @GetMapping("/commissions")
    @Operation(summary = "Consulter les commissions générées, comptabilisées et litigieuses/remboursées")
    public ResponseEntity<ApiResponse<CommissionSummaryDto>> getCommissions() {
        return ResponseEntity.ok(ApiResponse.ok(financeDashboardService.getCommissionsSummary()));
    }

    // --- PAIEMENTS MANUELS WAVE ---

    @GetMapping("/payments")
    @Operation(summary = "Lister les paiements Wave pour vérification")
    public ResponseEntity<ApiResponse<PageResponseDto<AdminPaymentDto>>> listPayments(
            @RequestParam(required = false) PaymentStatus status,
            @RequestParam(required = false) String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PaginationValidator.validateAndCreate(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<AdminPaymentDto> result = paymentService.listPaymentsForFinance(status, query, pageable);
        return ResponseEntity.ok(ApiResponse.ok(PageResponseDto.fromPage(result)));
    }

    @PostMapping("/payments/{paymentId}/verify-funds")
    @Operation(summary = "Étape 1 : Vérifier et récupérer les fonds reçus sur Wave Business")
    public ResponseEntity<ApiResponse<AdminPaymentDto>> verifyPaymentFunds(
            @PathVariable Long paymentId,
            @Valid @RequestBody(required = false) VerifyPaymentDecisionRequest request,
            Authentication authentication
    ) {
        User actor = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                paymentService.verifyManualWaveFunds(paymentId, request, actor),
                "Fonds récupérés et vérifiés sur Wave Business. Vous pouvez maintenant procéder à la validation finale."
        ));
    }

    @PostMapping("/payments/{paymentId}/confirm")
    @Operation(summary = "Étape 2 : Valider définitivement un paiement Wave après vérification des fonds")
    public ResponseEntity<ApiResponse<AdminPaymentDto>> confirmPayment(
            @PathVariable Long paymentId,
            @Valid @RequestBody(required = false) VerifyPaymentDecisionRequest request,
            Authentication authentication
    ) {
        User actor = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                paymentService.confirmManualWavePayment(paymentId, request, actor),
                "Paiement confirmé avec succès. La commande et le vendeur ont été notifiés."
        ));
    }

    @PostMapping("/payments/{paymentId}/reject")
    @Operation(summary = "Rejeter un paiement Wave après vérification")
    public ResponseEntity<ApiResponse<AdminPaymentDto>> rejectPayment(
            @PathVariable Long paymentId,
            @Valid @RequestBody VerifyPaymentDecisionRequest request,
            Authentication authentication
    ) {
        User actor = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                paymentService.rejectManualWavePayment(paymentId, request, actor),
                "Paiement rejeté et acheteur notifié."
        ));
    }

    @PostMapping("/payments/{paymentId}/request-info")
    @Operation(summary = "Demander des informations complémentaires sur un paiement Wave")
    public ResponseEntity<ApiResponse<AdminPaymentDto>> requestPaymentInfo(
            @PathVariable Long paymentId,
            @Valid @RequestBody VerifyPaymentDecisionRequest request,
            Authentication authentication
    ) {
        User actor = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                paymentService.requestAdditionalPaymentInfo(paymentId, request, actor),
                "Demande de précision transmise à l'acheteur."
        ));
    }

    // --- REVERSEMENTS VENDEURS ---

    @GetMapping("/payouts")
    @Operation(summary = "Lister les demandes et exécutions de reversement aux vendeurs")
    public ResponseEntity<ApiResponse<PageResponseDto<SellerPayoutDto>>> listPayouts(
            @RequestParam(required = false) PayoutStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PaginationValidator.validateAndCreate(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<SellerPayoutDto> result = sellerPayoutService.listPayouts(status, pageable);
        return ResponseEntity.ok(ApiResponse.ok(PageResponseDto.fromPage(result)));
    }

    @PostMapping("/payouts/{payoutId}/complete")
    @Operation(summary = "Enregistrer l'exécution vérifiée d'un transfert Wave vers le vendeur")
    public ResponseEntity<ApiResponse<SellerPayoutDto>> completePayout(
            @PathVariable Long payoutId,
            @Valid @RequestBody CompleteSellerPayoutRequest request,
            Authentication authentication
    ) {
        User actor = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                sellerPayoutService.completeManualPayout(payoutId, request, actor),
                "Reversement enregistré comme Effectué."
        ));
    }

    // --- LITIGES ---

    @GetMapping("/disputes")
    @Operation(summary = "Consulter tous les litiges financiers")
    public ResponseEntity<ApiResponse<PageResponseDto<DisputeDto>>> listDisputes(
            @RequestParam(required = false) DisputeStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PaginationValidator.validateAndCreate(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        return ResponseEntity.ok(ApiResponse.ok(PageResponseDto.fromPage(disputeService.listDisputes(status, pageable))));
    }

    @GetMapping("/disputes/{disputeId}")
    @Operation(summary = "Consulter le détail complet et l'historique d'un litige")
    public ResponseEntity<ApiResponse<DisputeDto>> getDisputeDetail(
            @PathVariable Long disputeId,
            Authentication authentication
    ) {
        User actor = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(disputeService.getDisputeDetail(disputeId, actor)));
    }

    @PostMapping("/disputes/{disputeId}/decide")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Prendre une décision d'arbitrage sur un litige (Administrateur uniquement)")
    public ResponseEntity<ApiResponse<DisputeDto>> decideDispute(
            @PathVariable Long disputeId,
            @Valid @RequestBody DisputeDecisionRequest request,
            Authentication authentication
    ) {
        User admin = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                disputeService.decideDispute(disputeId, request, admin),
                "Décision enregistrée et historisée."
        ));
    }

    // --- REMBOURSEMENTS ---

    @GetMapping("/refunds")
    @Operation(summary = "Lister tous les remboursements")
    public ResponseEntity<ApiResponse<PageResponseDto<RefundDto>>> listRefunds(
            @RequestParam(required = false) RefundStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PaginationValidator.validateAndCreate(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        return ResponseEntity.ok(ApiResponse.ok(PageResponseDto.fromPage(refundService.listRefunds(status, pageable))));
    }

    @PostMapping("/refunds/authorize")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Autoriser un remboursement sur une commande payée (Administrateur uniquement)")
    public ResponseEntity<ApiResponse<RefundDto>> authorizeRefund(
            @Valid @RequestBody AuthorizeRefundRequest request,
            Authentication authentication
    ) {
        User admin = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                refundService.authorizeRefund(request, admin),
                "Remboursement autorisé et transmis au Gestionnaire financier."
        ));
    }

    @PostMapping("/refunds/{refundId}/prepare")
    @Operation(summary = "Marquer un remboursement autorisé comme préparé")
    public ResponseEntity<ApiResponse<RefundDto>> prepareRefund(
            @PathVariable Long refundId,
            Authentication authentication
    ) {
        User actor = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                refundService.prepareRefund(refundId, actor),
                "Remboursement marqué comme préparé."
        ));
    }

    @PostMapping("/refunds/{refundId}/complete")
    @Operation(summary = "Valider l'exécution réelle d'un remboursement sur Wave Business")
    public ResponseEntity<ApiResponse<RefundDto>> completeRefund(
            @PathVariable Long refundId,
            @Valid @RequestBody CompleteRefundRequest request,
            Authentication authentication
    ) {
        User actor = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                refundService.completeManualRefund(refundId, request, actor),
                "Remboursement confirmé et enregistré comme Remboursé."
        ));
    }

    // --- JOURNAL FINANCIER IMMUABLE ---

    @GetMapping("/journal")
    @Operation(summary = "Consulter le journal immuable des opérations financières")
    public ResponseEntity<ApiResponse<PageResponseDto<FinancialOperationDto>>> listJournal(
            @RequestParam(required = false) FinancialOperationType type,
            @RequestParam(required = false) String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size
    ) {
        Pageable pageable = PaginationValidator.validateAndCreate(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        return ResponseEntity.ok(ApiResponse.ok(PageResponseDto.fromPage(
                financialJournalService.searchOperations(type, query, pageable))));
    }

    @PostMapping("/journal/corrections")
    @Operation(summary = "Enregistrer une opération corrective justifiée (sans suppression)")
    public ResponseEntity<ApiResponse<FinancialOperationDto>> createCorrection(
            @Valid @RequestBody CreateCorrectionOperationRequest request,
            Authentication authentication
    ) {
        User actor = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                financialJournalService.createCorrection(request, actor),
                "Opération corrective enregistrée dans le journal immuable."
        ));
    }

    @GetMapping(value = "/journal/export", produces = "text/csv")
    @Operation(summary = "Exporter le journal financier complet au format CSV")
    public ResponseEntity<byte[]> exportJournalCsv() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=journal-financier-revibeflip.csv")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(financialJournalService.exportOperationsCsv());
    }

    // --- RAPPROCHEMENT WAVE BUSINESS ---

    @PostMapping("/reconciliation/run")
    @Operation(summary = "Exécuter un rapprochement entre RevibeFlip et les lignes Wave Business")
    public ResponseEntity<ApiResponse<ReconciliationBatchDto>> runReconciliation(
            @Valid @RequestBody RunReconciliationRequest request,
            Authentication authentication
    ) {
        User actor = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                waveReconciliationService.runReconciliation(request, actor),
                "Rapprochement Wave exécuté."
        ));
    }

    @GetMapping("/reconciliation/batches")
    @Operation(summary = "Lister les derniers lots de rapprochement Wave")
    public ResponseEntity<ApiResponse<List<ReconciliationBatchDto>>> listBatches() {
        return ResponseEntity.ok(ApiResponse.ok(waveReconciliationService.getRecentBatches()));
    }

    @GetMapping("/reconciliation/anomalies")
    @Operation(summary = "Lister les anomalies de rapprochement")
    public ResponseEntity<ApiResponse<List<ReconciliationAnomalyDto>>> listAnomalies(
            @RequestParam(required = false) AnomalyStatus status
    ) {
        return ResponseEntity.ok(ApiResponse.ok(waveReconciliationService.getAnomalies(status)));
    }

    @PostMapping("/reconciliation/anomalies/{anomalyId}/resolve")
    @Operation(summary = "Marquer une anomalie de rapprochement comme résolue ou ignorée avec justification")
    public ResponseEntity<ApiResponse<ReconciliationAnomalyDto>> resolveAnomaly(
            @PathVariable Long anomalyId,
            @Valid @RequestBody ResolveAnomalyRequest request,
            Authentication authentication
    ) {
        User actor = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
                waveReconciliationService.resolveAnomaly(anomalyId, request, actor),
                "Statut de l'anomalie mis à jour."
        ));
    }
}
