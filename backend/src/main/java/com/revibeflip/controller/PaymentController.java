package com.revibeflip.controller;

import com.revibeflip.dto.ApiResponse;
import com.revibeflip.dto.PayTechIpnPayload;
import com.revibeflip.dto.PaymentDto;
import com.revibeflip.dto.PaymentInitiationResponse;
import com.revibeflip.dto.ProcessPaymentRequest;
import com.revibeflip.dto.finance.FinanceDtos.SubmitWaveProofRequest;
import com.revibeflip.dto.finance.FinanceDtos.WavePaymentConfigDto;
import com.revibeflip.entity.User;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.service.PaymentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Contrôleur REST des paiements PayTech, webhooks IPN et vérification de statut.
 */
@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
@Slf4j
@Tag(name = "Paiements PayTech", description = "Initiation de paiement PayTech, webhook IPN sécurisé et vérification de statut")
public class PaymentController {

    private final PaymentService paymentService;
    private final UserRepository userRepository;
    private final com.revibeflip.security.ClientIpResolver clientIpResolver;

    private User resolveUser(Authentication authentication) {
        if (authentication == null) {
            throw new AccessDeniedException("Authentification requise");
        }
        return userRepository.findByIdentifier(authentication.getName())
                .orElseThrow(() -> new AccessDeniedException("Utilisateur non trouvé"));
    }

    @GetMapping("/wave-config")
    @Operation(summary = "Obtenir les instructions de paiement Wave Business marchand")
    public ResponseEntity<ApiResponse<WavePaymentConfigDto>> getWaveConfig(
            @RequestParam(required = false) java.math.BigDecimal amount,
            @RequestParam(required = false) String orderNumber
    ) {
        return ResponseEntity.ok(ApiResponse.ok(paymentService.getWavePaymentConfig(amount, orderNumber)));
    }

    @PostMapping({"/initiate", "/process"})
    @Operation(summary = "Initier un paiement", description = "En mode Wave manuel, retourne les instructions de transfert Wave Business avec référence unique commande.")
    public ResponseEntity<ApiResponse<PaymentInitiationResponse>> initiatePayment(
            @Valid @RequestBody ProcessPaymentRequest request,
            Authentication authentication
    ) {
        User buyer = resolveUser(authentication);
        PaymentInitiationResponse response = paymentService.initiatePayment(request, buyer);
        String msg = "WAVE_MANUAL".equals(response.getProviderMode())
                ? "Instructions de paiement Wave générées. Effectuez le transfert et renseignez votre référence."
                : "Demande de paiement initialisée.";
        return ResponseEntity.ok(ApiResponse.ok(response, msg));
    }

    @PostMapping("/order/{orderId}/submit-wave-proof")
    @Operation(summary = "Soumettre la référence et la preuve facultative d'un paiement Wave")
    public ResponseEntity<ApiResponse<PaymentDto>> submitWaveProof(
            @PathVariable Long orderId,
            @Valid @RequestBody SubmitWaveProofRequest request,
            Authentication authentication
    ) {
        User buyer = resolveUser(authentication);
        PaymentDto updated = paymentService.submitManualWaveProof(orderId, request, buyer);
        return ResponseEntity.ok(ApiResponse.ok(updated, "Référence Wave soumise. Votre paiement est en attente de vérification."));
    }

    @PostMapping("/wave-webhook")
    @Operation(summary = "Webhook officiel Wave Checkout API", description = "Endpoint public vérifié par signature HMAC Wave-Signature.")
    public ResponseEntity<Map<String, Object>> handleWaveWebhook(
            @RequestBody String rawBody,
            @RequestHeader(value = "Wave-Signature", required = false) String waveSignature
    ) {
        paymentService.handleWaveCheckoutWebhook(rawBody, waveSignature);
        return ResponseEntity.ok(Map.of("status", "ok"));
    }

    @PostMapping("/ipn")
    @Operation(summary = "Webhook IPN PayTech", description = "Endpoint public recevant les notifications de paiement signées par PayTech.")
    public ResponseEntity<Map<String, Object>> handleIpn(
            @RequestBody PayTechIpnPayload payload,
            HttpServletRequest request
    ) {
        String sourceIp = extractClientIp(request);
        paymentService.handlePayTechIpn(payload, sourceIp);
        return ResponseEntity.ok(Map.of("status", "ok"));
    }

    /**
     * Webhook IPN de retour de virement vendeur PayTech.
     *
     * <p>Règle : Seul un virement en cours (PROCESSING) peut changer d'état par ce canal.
     * Les identifiants ou statuts non textuels sont rejetés sans erreur 500 avec réponse 200.
     * <p>Pourquoi : Empêcher l'injection de types inattendus et la modification frauduleuse
     * de virements dans des états terminaux ou nécessitant une action manuelle.
     */
    @PostMapping("/transfer-ipn")
    @Operation(summary = "Webhook IPN Transfert PayTech", description = "Endpoint public recevant les notifications de statut de versement vendeur.")
    public ResponseEntity<Map<String, Object>> handleTransferIpn(@RequestBody(required = false) Map<String, Object> payload) {
        if (payload == null) {
            // SEC-02 : Ignorer les payloads vides pour éviter les NullPointerException
            log.warn("Transfer IPN ignoré : corps de requête manquant.");
            return ResponseEntity.ok(Map.of("status", "ok"));
        }

        Object rawExternalId = payload.get("external_id");
        Object rawStatus = payload.get("status");

        // SEC-02 : Rejet sans conversion String si external_id n'est pas une chaîne pour éviter les désérialisations imprévues
        if (rawExternalId != null && !(rawExternalId instanceof String)) {
            log.warn("Transfer IPN ignoré : type invalide pour external_id (reçu: {}).",
                    rawExternalId.getClass().getSimpleName());
            return ResponseEntity.ok(Map.of("status", "ok"));
        }

        // SEC-02 : Rejet sans conversion String si status n'est pas une chaîne
        if (rawStatus != null && !(rawStatus instanceof String)) {
            String sanitizedRef = PaymentService.sanitizeAndTruncateRef(rawExternalId instanceof String s ? s : null);
            log.warn("Transfer IPN ignoré : type invalide pour status (ref: {}, reçu: {}).",
                    sanitizedRef, rawStatus.getClass().getSimpleName());
            return ResponseEntity.ok(Map.of("status", "ok"));
        }

        String externalId = (String) rawExternalId;
        String status = (String) rawStatus;
        paymentService.handleTransferIpn(externalId, status);
        return ResponseEntity.ok(Map.of("status", "ok"));
    }

    @GetMapping("/order/{orderId}/verify")
    @Operation(summary = "Vérifier l'état réel du paiement d'une commande auprès de PayTech")
    public ResponseEntity<ApiResponse<PaymentDto>> verifyPayment(
            @PathVariable Long orderId,
            Authentication authentication
    ) {
        User requester = resolveUser(authentication);
        PaymentDto payment = paymentService.verifyOrderPaymentStatus(orderId, requester);
        return ResponseEntity.ok(ApiResponse.ok(payment));
    }

    @GetMapping("/order/{orderId}")
    @Operation(summary = "Obtenir les informations de paiement d'une commande")
    public ResponseEntity<ApiResponse<PaymentDto>> getPaymentByOrderId(
            @PathVariable Long orderId,
            Authentication authentication
    ) {
        User requester = resolveUser(authentication);
        PaymentDto payment = paymentService.getPaymentByOrderId(orderId, requester);
        return ResponseEntity.ok(ApiResponse.ok(payment));
    }

    private String extractClientIp(HttpServletRequest request) {
        return clientIpResolver.resolve(request);
    }
}
