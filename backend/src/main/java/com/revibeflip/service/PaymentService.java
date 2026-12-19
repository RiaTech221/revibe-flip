package com.revibeflip.service;

import com.revibeflip.dto.AdminPaymentDto;
import com.revibeflip.dto.PayTechIpnPayload;
import com.revibeflip.dto.PaymentDto;
import com.revibeflip.dto.PaymentInitiationResponse;
import com.revibeflip.dto.ProcessPaymentRequest;
import com.revibeflip.dto.finance.FinanceDtos.SubmitWaveProofRequest;
import com.revibeflip.dto.finance.FinanceDtos.UpdateWaveModeRequest;
import com.revibeflip.dto.finance.FinanceDtos.VerifyPaymentDecisionRequest;
import com.revibeflip.dto.finance.FinanceDtos.WaveModeStatusDto;
import com.revibeflip.dto.finance.FinanceDtos.WavePaymentConfigDto;
import com.revibeflip.payment.WaveApiCheckoutClient;
import com.revibeflip.entity.ChatOffer;
import com.revibeflip.entity.Order;
import com.revibeflip.entity.OrderItem;
import com.revibeflip.entity.Payment;
import com.revibeflip.entity.PlatformSetting;
import com.revibeflip.entity.Product;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.*;
import com.revibeflip.payment.ManualWaveProvider;
import com.revibeflip.payment.PayTechProperties;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.payment.WavePaymentProvider;
import com.revibeflip.payment.WaveProperties;
import com.revibeflip.repository.ChatOfferRepository;
import com.revibeflip.repository.DeliveryRepository;
import com.revibeflip.repository.DisputeRepository;
import com.revibeflip.repository.OrderRepository;
import com.revibeflip.repository.PaymentRepository;
import com.revibeflip.repository.PlatformSettingRepository;
import com.revibeflip.repository.ProductRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Service métier de gestion des paiements PayTech, conservation des fonds,
 * grand livre immuable et versements aux vendeurs.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class PaymentService {

    private final PaymentRepository paymentRepository;
    private final OrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final DeliveryRepository deliveryRepository;
    private final NotificationService notificationService;
    private final ChatOfferRepository chatOfferRepository;
    private final PaymentGateway paymentGateway;
    private final PayTechProperties payTechProperties;
    private final LedgerService ledgerService;
    private final EscrowReleaseOperations escrowReleaseOperations;
    private final WaveProperties waveProperties;
    private final ManualWaveProvider manualWaveProvider;
    private final SellerPayoutService sellerPayoutService;
    private final FinancialJournalService financialJournalService;
    private final DisputeRepository disputeRepository;
    private final PlatformSettingRepository platformSettingRepository;
    private final AdminService adminService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private FeatureGuard featureGuard;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private SystemErrorTracker systemErrorTracker;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private MaintainerAlertService maintainerAlertService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ContactUnlockService contactUnlockService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private WaveApiCheckoutClient waveApiCheckoutClient;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    public PaymentProviderMode resolveActiveWaveMode() {
        if (waveProperties.getMode() == PaymentProviderMode.PAYTECH_LEGACY) {
            return PaymentProviderMode.PAYTECH_LEGACY;
        }
        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc().orElse(null);
        String configuredMode = (setting != null && setting.getWavePaymentMode() != null && !setting.getWavePaymentMode().isBlank())
                ? setting.getWavePaymentMode().trim().toUpperCase(java.util.Locale.ROOT)
                : (waveProperties.getMode() != null ? waveProperties.getMode().name() : PaymentProviderMode.WAVE_MANUAL.name());

        if (PaymentProviderMode.WAVE_API.name().equals(configuredMode) && waveProperties.isApiCheckoutReady()) {
            return PaymentProviderMode.WAVE_API;
        }
        if (PaymentProviderMode.PAYTECH_LEGACY.name().equals(configuredMode)) {
            return PaymentProviderMode.PAYTECH_LEGACY;
        }
        return PaymentProviderMode.WAVE_MANUAL;
    }

    @Transactional(readOnly = true)
    public WaveModeStatusDto getWaveModeStatus() {
        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc().orElse(null);
        String successUrl = (setting != null && setting.getWaveCheckoutSuccessUrl() != null && !setting.getWaveCheckoutSuccessUrl().isBlank())
                ? setting.getWaveCheckoutSuccessUrl().trim()
                : waveProperties.getSuccessUrl();
        String errorUrl = (setting != null && setting.getWaveCheckoutErrorUrl() != null && !setting.getWaveCheckoutErrorUrl().isBlank())
                ? setting.getWaveCheckoutErrorUrl().trim()
                : waveProperties.getErrorUrl();

        return WaveModeStatusDto.builder()
                .activeMode(resolveActiveWaveMode().name())
                .apiKeyConfigured(waveProperties.isApiConfigured())
                .webhookSecretConfigured(waveProperties.isWebhookSecretConfigured())
                .apiCheckoutReady(waveProperties.isApiCheckoutReady())
                .manualLinkConfigured(waveProperties.isPaymentLinkConfigured())
                .webhookEndpointPath("/api/payments/wave-webhook")
                .successUrl(successUrl)
                .errorUrl(errorUrl)
                .updatedBy(setting != null && setting.getUpdatedBy() != null ? setting.getUpdatedBy().getFullName() : "Système")
                .updatedAt(setting != null ? setting.getUpdatedAt() : null)
                .build();
    }

    @Transactional
    public WaveModeStatusDto updateWaveMode(UpdateWaveModeRequest request, User admin) {
        if (admin == null || admin.getRole() != Role.ROLE_ADMIN) {
            throw new AccessDeniedException("Seul un administrateur peut basculer le mode de paiement Wave.");
        }
        String target = request.getWavePaymentMode() != null
                ? request.getWavePaymentMode().trim().toUpperCase(java.util.Locale.ROOT)
                : "";
        if (!PaymentProviderMode.WAVE_MANUAL.name().equals(target) && !PaymentProviderMode.WAVE_API.name().equals(target)) {
            throw new IllegalArgumentException("Mode invalide. Valeurs acceptées : WAVE_MANUAL ou WAVE_API.");
        }
        if (PaymentProviderMode.WAVE_API.name().equals(target) && !waveProperties.isApiCheckoutReady()) {
            throw new IllegalStateException(
                    "Impossible d'activer l'API Wave Checkout : configurez WAVE_API_KEY et WAVE_WEBHOOK_SECRET dans le fichier .env puis redémarrez le backend."
            );
        }

        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc()
                .orElseGet(() -> platformSettingRepository.save(PlatformSetting.builder().build()));

        String previousMode = setting.getWavePaymentMode();
        setting.setWavePaymentMode(target);
        if (request.getSuccessUrl() != null) {
            String cleanSuccess = request.getSuccessUrl().trim();
            if (!cleanSuccess.isEmpty() && !cleanSuccess.startsWith("http://") && !cleanSuccess.startsWith("https://")) {
                throw new IllegalArgumentException("L'URL de succès doit commencer par https:// ou http://.");
            }
            setting.setWaveCheckoutSuccessUrl(cleanSuccess.isEmpty() ? null : cleanSuccess);
        }
        if (request.getErrorUrl() != null) {
            String cleanError = request.getErrorUrl().trim();
            if (!cleanError.isEmpty() && !cleanError.startsWith("http://") && !cleanError.startsWith("https://")) {
                throw new IllegalArgumentException("L'URL d'annulation doit commencer par https:// ou http://.");
            }
            setting.setWaveCheckoutErrorUrl(cleanError.isEmpty() ? null : cleanError);
        }
        setting.setUpdatedBy(admin);
        platformSettingRepository.save(setting);

        adminService.logAdminAction(
                admin,
                "WAVE_PAYMENT_MODE_UPDATED",
                "PLATFORM_SETTING",
                String.valueOf(setting.getId()),
                "Basculement mode paiement Wave : " + previousMode + " -> " + target
        );

        return getWaveModeStatus();
    }

    /**
     * Traite le webhook officiel Wave Checkout API (checkout.session.completed) avec vérification HMAC-SHA256.
     */
    @Transactional
    public void handleWaveCheckoutWebhook(String rawBody, String signatureHeader) {
        if (waveApiCheckoutClient == null || !waveApiCheckoutClient.verifyWebhookSignature(signatureHeader, rawBody)) {
            throw new AccessDeniedException("Signature Wave-Signature invalide ou absente.");
        }
        if (objectMapper == null) {
            throw new IllegalStateException("ObjectMapper non initialisé.");
        }
        try {
            com.fasterxml.jackson.databind.JsonNode root = objectMapper.readTree(rawBody);
            String eventType = root.path("type").asText("");
            if (!"checkout.session.completed".equalsIgnoreCase(eventType)) {
                log.info("Webhook Wave ignoré (type={})", eventType);
                return;
            }
            com.fasterxml.jackson.databind.JsonNode data = root.path("data");
            String paymentStatus = data.path("payment_status").asText("");
            String checkoutStatus = data.path("checkout_status").asText("");
            if (!"succeeded".equalsIgnoreCase(paymentStatus) && !"complete".equalsIgnoreCase(checkoutStatus)) {
                log.info("Webhook Wave ignoré (payment_status={}, checkout_status={})", paymentStatus, checkoutStatus);
                return;
            }

            String clientRef = data.path("client_reference").asText("");
            String sessionId = data.path("id").asText("");
            String transactionId = data.path("transaction_id").asText(sessionId);
            String amountStr = data.path("amount").asText("");

            Order order = null;
            if (!clientRef.isBlank()) {
                order = orderRepository.findByOrderNumber(clientRef).orElse(null);
            }
            Payment payment = null;
            if (order != null) {
                payment = paymentRepository.findByOrderIdForUpdate(order.getId()).orElse(null);
            } else if (!sessionId.isBlank()) {
                payment = paymentRepository.findByPaytechToken(sessionId).orElse(null);
                if (payment != null) {
                    order = payment.getOrder();
                }
            }
            if (order == null || payment == null) {
                log.warn("Webhook Wave : commande introuvable (client_reference={}, sessionId={})", clientRef, sessionId);
                return;
            }
            if (payment.getStatus() == PaymentStatus.SUCCESS) {
                log.info("Webhook Wave déjà traité (idempotent) pour commande {}", order.getOrderNumber());
                return;
            }
            if (!amountStr.isBlank()) {
                BigDecimal paidAmount = new BigDecimal(amountStr.trim());
                if (paidAmount.compareTo(order.getTotalAmount()) != 0) {
                    log.error("Webhook Wave rejeté : montant reçu {} != attendu {} pour commande {}",
                            paidAmount, order.getTotalAmount(), order.getOrderNumber());
                    return;
                }
            }

            payment.setProviderMode(PaymentProviderMode.WAVE_API);
            payment.setWaveTransactionReference(transactionId);
            payment.setGatewayResponsePayload(rawBody);
            finalizePaidOrder(order, payment, transactionId);
            log.info("Webhook Wave Checkout validé automatiquement pour commande {} (tx={})", order.getOrderNumber(), transactionId);
        } catch (AccessDeniedException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Erreur traitement webhook Wave : {}", ex.getMessage());
            throw new IllegalStateException("Erreur lors du traitement du webhook Wave.", ex);
        }
    }

    /**
     * Initie un paiement PayTech pour une commande.
     * Le montant est exclusivement recalculé/lu depuis la base côté serveur.
     * La commande reste en attente jusqu'à réception de l'IPN ou vérification serveur.
     */
    @Transactional
    public PaymentInitiationResponse initiatePayment(ProcessPaymentRequest request, User buyer) {
        if (featureGuard != null) featureGuard.assertEnabled(com.revibeflip.entity.enums.PlatformFeature.PAYMENT);
        if (Boolean.TRUE.equals(buyer.getIsSuspended())) {
            throw new IllegalStateException("Votre compte est actuellement suspendu. Impossible d'effectuer un paiement.");
        }

        Order order = orderRepository.findByIdForUpdate(request.getOrderId())
                .orElseThrow(() -> new IllegalArgumentException("Commande non trouvée."));

        if (!order.getBuyer().getId().equals(buyer.getId())) {
            throw new AccessDeniedException("Vous ne pouvez payer que vos propres commandes.");
        }

        if (OrderStatus.COMPLETED.equals(order.getStatus()) || OrderStatus.PAID_ESCROW_LOCKED.equals(order.getStatus())) {
            throw new IllegalStateException("Cette commande a déjà été payée.");
        }

        if (order.getStatus() == OrderStatus.EXPIRED || order.getStatus() == OrderStatus.CANCELLED) {
            throw new IllegalStateException("Cette commande est expirée ou annulée. Le paiement est impossible.");
        }

        if (order.getReservationExpiresAt() != null && LocalDateTime.now().isAfter(order.getReservationExpiresAt())) {
            order.setStatus(OrderStatus.EXPIRED);
            releaseReservedProducts(order);
            orderRepository.save(order);
            throw new IllegalStateException("Le délai de réservation de cette commande a expiré. L'article a été remis en vente.");
        }

        if (order.getChatOfferId() != null) {
            ChatOffer offer = chatOfferRepository.findById(order.getChatOfferId())
                    .orElseThrow(() -> new IllegalStateException("Offre liée introuvable."));
            if (offer.getStatus() != OfferStatus.OFFER_ACCEPTED) {
                throw new IllegalStateException("Le paiement est impossible car l'offre n'a pas été acceptée.");
            }
        }

        // Vérifier que les articles n'ont pas déjà été vendus à un autre acheteur
        ensureProductsAvailableForSale(order);

        OrderStateMachine.validateTransition(order.getStatus(), OrderStatus.PAID_ESCROW_LOCKED);

        // Mode actif dynamique (Admin Maintenance : WAVE_API ou WAVE_MANUAL)
        PaymentProviderMode activeWaveMode = resolveActiveWaveMode();

        if (activeWaveMode == PaymentProviderMode.WAVE_API && waveApiCheckoutClient != null) {
            PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc().orElse(null);
            String baseSuccess = (setting != null && setting.getWaveCheckoutSuccessUrl() != null && !setting.getWaveCheckoutSuccessUrl().isBlank())
                    ? setting.getWaveCheckoutSuccessUrl().trim()
                    : waveProperties.getSuccessUrl();
            String baseError = (setting != null && setting.getWaveCheckoutErrorUrl() != null && !setting.getWaveCheckoutErrorUrl().isBlank())
                    ? setting.getWaveCheckoutErrorUrl().trim()
                    : waveProperties.getErrorUrl();
            String sepS = baseSuccess.contains("?") ? "&" : "?";
            String sepE = baseError.contains("?") ? "&" : "?";
            String successUrl = baseSuccess + sepS + "orderId=" + order.getId() + "&status=success";
            String errorUrl = baseError + sepE + "orderId=" + order.getId() + "&status=cancel";

            WaveApiCheckoutClient.WaveCheckoutSessionResult session = waveApiCheckoutClient.createCheckoutSession(
                    order.getOrderNumber(),
                    order.getTotalAmount(),
                    successUrl,
                    errorUrl
            );

            Payment payment = paymentRepository.findByOrderId(order.getId())
                    .orElse(Payment.builder()
                            .order(order)
                            .amount(order.getTotalAmount())
                            .validationFee(order.getValidationFee())
                            .build());
            payment.setProviderMode(PaymentProviderMode.WAVE_API);
            payment.setPaymentMethod(PaymentMethod.WAVE);
            payment.setTransactionReference(order.getOrderNumber());
            payment.setPaytechToken(session.sessionId());
            payment.setGatewayResponsePayload(session.rawPayload());
            if (payment.getStatus() == null || payment.getStatus() == PaymentStatus.FAILED || payment.getStatus() == PaymentStatus.REJECTED) {
                payment.setStatus(PaymentStatus.INITIATED);
            }
            payment.setEscrowStatus(EscrowStatus.LOCKED);
            if (request.getPhoneNumber() != null && !request.getPhoneNumber().isBlank()) {
                payment.setPayerPhoneNumber(request.getPhoneNumber());
            }
            paymentRepository.save(payment);

            return PaymentInitiationResponse.builder()
                    .orderId(order.getId())
                    .orderNumber(order.getOrderNumber())
                    .reference(order.getOrderNumber())
                    .token(session.sessionId())
                    .redirectUrl(session.waveLaunchUrl())
                    .amount(order.getTotalAmount())
                    .currency("XOF")
                    .providerMode(PaymentProviderMode.WAVE_API.name())
                    .paymentLink(session.waveLaunchUrl())
                    .waveLinkAvailable(true)
                    .build();
        }

        // Mode Wave Business manuel (QR Code + lien marchand + vérification Finance)
        if (activeWaveMode == PaymentProviderMode.WAVE_MANUAL) {
            WavePaymentProvider.WavePaymentInstructions instr = manualWaveProvider.createPaymentInstructions(
                    new WavePaymentProvider.WavePaymentRequest(
                            order.getId(),
                            order.getOrderNumber(),
                            order.getOrderNumber(),
                            order.getTotalAmount(),
                            "FCFA",
                            buyer.getFullName(),
                            buyer.getPhone()
                    )
            );

            Payment payment = paymentRepository.findByOrderId(order.getId())
                    .orElse(Payment.builder()
                            .order(order)
                            .amount(order.getTotalAmount())
                            .validationFee(order.getValidationFee())
                            .build());

            payment.setProviderMode(PaymentProviderMode.WAVE_MANUAL);
            payment.setPaymentMethod(PaymentMethod.WAVE);
            payment.setTransactionReference(order.getOrderNumber());
            if (payment.getStatus() == null || payment.getStatus() == PaymentStatus.FAILED || payment.getStatus() == PaymentStatus.REJECTED) {
                payment.setStatus(PaymentStatus.INITIATED);
            }
            payment.setEscrowStatus(EscrowStatus.LOCKED);
            if (request.getPhoneNumber() != null && !request.getPhoneNumber().isBlank()) {
                payment.setPayerPhoneNumber(request.getPhoneNumber());
            }
            paymentRepository.save(payment);

            return PaymentInitiationResponse.builder()
                    .orderId(order.getId())
                    .orderNumber(order.getOrderNumber())
                    .reference(order.getOrderNumber())
                    .redirectUrl(null)
                    .amount(order.getTotalAmount())
                    .currency(instr.currency())
                    .providerMode(PaymentProviderMode.WAVE_MANUAL.name())
                    .merchantName(instr.merchantName())
                    .merchantPhone(instr.merchantPhone())
                    .instructionsText(instr.instructionsText())
                    .paymentLink(instr.checkoutRedirectUrl())
                    .waveLinkAvailable(instr.checkoutRedirectUrl() != null && !instr.checkoutRedirectUrl().isBlank())
                    .build();
        }

        String itemName = order.getProduct() != null ? order.getProduct().getTitle() : "Commande " + order.getOrderNumber();
        String customerPhone = (request.getPhoneNumber() != null && !request.getPhoneNumber().isBlank())
                ? request.getPhoneNumber()
                : buyer.getPhone();
        PaymentGateway.PaymentInitiationResult result;
        try {
            result = paymentGateway.initiatePayment(
                    new PaymentGateway.PaymentInitiationRequest(
                            order.getOrderNumber(),
                            itemName,
                            "Paiement commande " + order.getOrderNumber(),
                            order.getTotalAmount(),
                            "XOF",
                            request.getPaymentMethod(),
                            "{\"orderId\":" + order.getId() + "}",
                            customerPhone,
                            buyer.getFullName()
                    )
            );
        } catch (Exception ex) {
            if (systemErrorTracker != null) {
                systemErrorTracker.recordError(
                        SystemErrorTracker.LEVEL_CRITICAL,
                        "PAYTECH_GATEWAY",
                        "PaymentService",
                        "Échec d'initiation PayTech pour commande " + order.getOrderNumber() + ": " + ex.getMessage(),
                        order.getOrderNumber()
                );
            }
            if (maintainerAlertService != null) {
                maintainerAlertService.recordServiceDown(
                        "PAYTECH",
                        "Passerelle PayTech indisponible ou erreur d'initiation: " + ex.getMessage(),
                        order.getOrderNumber()
                );
                maintainerAlertService.recordPaymentFailure(
                        order.getOrderNumber(),
                        "Échec d'initiation PayTech: " + ex.getMessage(),
                        order.getOrderNumber()
                );
            }
            throw ex;
        }

        Payment payment = paymentRepository.findByOrderId(order.getId())
                .orElse(Payment.builder()
                        .order(order)
                        .amount(order.getTotalAmount())
                        .validationFee(order.getValidationFee())
                        .build());

        payment.setProviderMode(PaymentProviderMode.PAYTECH_LEGACY);
        payment.setPaymentMethod(request.getPaymentMethod());
        payment.setTransactionReference(order.getOrderNumber());
        payment.setPaytechToken(result.token());
        payment.setStatus(PaymentStatus.INITIATED);
        payment.setEscrowStatus(EscrowStatus.LOCKED);
        payment.setPayerPhoneNumber(request.getPhoneNumber());
        payment.setGatewayResponsePayload(result.rawPayload());
        paymentRepository.save(payment);

        return PaymentInitiationResponse.builder()
                .orderId(order.getId())
                .orderNumber(order.getOrderNumber())
                .reference(order.getOrderNumber())
                .token(result.token())
                .redirectUrl(result.redirectUrl())
                .amount(order.getTotalAmount())
                .currency("XOF")
                .providerMode(PaymentProviderMode.PAYTECH_LEGACY.name())
                .build();
    }

    /**
     * Traitement transactionnel, idempotent et sécurisé de la notification IPN PayTech.
     */
    @Transactional
    public void handlePayTechIpn(PayTechIpnPayload payload, String sourceIp) {
        List<String> allowedIps = payTechProperties.getAllowedIpList();
        if (!allowedIps.isEmpty() && (sourceIp == null || !allowedIps.contains(sourceIp))) {
            log.warn("IPN PayTech rejeté : IP source non autorisée ({}).", sourceIp);
            throw new AccessDeniedException("IP source non autorisée.");
        }

        if (!paymentGateway.verifyIpnSignature(payload.getApiKeySha256(), payload.getApiSecretSha256())) {
            log.warn("IPN PayTech rejeté : signature SHA-256 invalide pour ref={}.", payload.getRefCommand());
            throw new AccessDeniedException("Signature IPN invalide.");
        }

        if (payload.getRefCommand() == null || payload.getRefCommand().isBlank()) {
            throw new IllegalArgumentException("Référence commande manquante dans l'IPN.");
        }

        String refCommand = payload.getRefCommand().trim();
        if (refCommand.startsWith(ContactUnlockService.REFERENCE_PREFIX) && contactUnlockService != null) {
            contactUnlockService.handlePayTechIpn(payload);
            return;
        }

        Order order = orderRepository.findByOrderNumberForUpdate(refCommand)
                .orElseThrow(() -> new IllegalArgumentException("Commande introuvable pour référence IPN."));

        Payment payment = paymentRepository.findByOrderId(order.getId())
                .orElseThrow(() -> new IllegalStateException("Transaction de paiement introuvable pour cette commande."));

        // Idempotence : un IPN reçu deux fois ne produit aucun doublon
        if (payment.getStatus() == PaymentStatus.SUCCESS
                || order.getStatus() == OrderStatus.PAID_ESCROW_LOCKED
                || order.getStatus() == OrderStatus.COMPLETED) {
            log.info("IPN déjà traité (idempotent) pour commande {}.", order.getOrderNumber());
            return;
        }

        String event = payload.getTypeEvent() != null ? payload.getTypeEvent().trim().toLowerCase() : "";
        if ("sale_canceled".equals(event) || "sale_failed".equals(event) || "canceled".equals(event)) {
            payment.setStatus(PaymentStatus.FAILED);
            payment.setGatewayResponsePayload("IPN:" + event);
            paymentRepository.save(payment);
            log.info("Paiement annulé ou échoué via IPN pour commande {}.", order.getOrderNumber());
            if (systemErrorTracker != null) {
                systemErrorTracker.recordError(
                        SystemErrorTracker.LEVEL_ERROR,
                        "PAYMENT_FAILED",
                        "PayTechIPN",
                        "Paiement échoué/annulé via IPN (" + event + ") pour la commande " + order.getOrderNumber(),
                        order.getOrderNumber()
                );
            }
            if (maintainerAlertService != null) {
                maintainerAlertService.recordPaymentFailure(
                        order.getOrderNumber(),
                        "IPN PayTech: " + event,
                        order.getOrderNumber()
                );
            }
            return;
        }

        if (!"sale_complete".equals(event) && !"complete".equals(event)) {
            log.info("Événement IPN ignoré ({}) pour commande {}.", event, order.getOrderNumber());
            return;
        }

        // Vérification devise & montant
        if (payload.getCurrency() != null && !"XOF".equalsIgnoreCase(payload.getCurrency().trim())) {
            throw new IllegalStateException("Devise IPN incohérente : " + payload.getCurrency());
        }

        BigDecimal receivedAmount = payload.getFinalItemPrice() != null ? payload.getFinalItemPrice() : payload.getItemPrice();
        if (receivedAmount == null || receivedAmount.compareTo(order.getTotalAmount()) != 0) {
            log.warn("Montant IPN incohérent pour commande {} : attendu={}, reçu={}.",
                    order.getOrderNumber(), order.getTotalAmount(), receivedAmount);
            throw new IllegalStateException("Montant IPN incohérent avec la commande.");
        }

        // Confirmation auprès de PayTech get-status si token disponible
        String tokenToCheck = payload.getToken() != null && !payload.getToken().isBlank()
                ? payload.getToken()
                : payment.getPaytechToken();
        if (tokenToCheck != null && !tokenToCheck.isBlank()) {
            PaymentGateway.PaymentStatusResult statusResult = paymentGateway.getPaymentStatus(tokenToCheck);
            if (statusResult.found() && statusResult.status() != null
                    && !"complete".equalsIgnoreCase(statusResult.status())
                    && !"completed".equalsIgnoreCase(statusResult.status())
                    && !"paid".equalsIgnoreCase(statusResult.status())
                    && !"success".equalsIgnoreCase(statusResult.status())) {
                throw new IllegalStateException("Vérification serveur PayTech non confirmée (statut: " + statusResult.status() + ").");
            }
        }

        finalizePaidOrder(order, payment, tokenToCheck);
    }

    /**
     * Vérifie le statut réel d'un paiement auprès de PayTech (appelé par la page de retour ou la tâche planifiée).
     */
    @Transactional
    public PaymentDto verifyOrderPaymentStatus(Long orderId, User requester) {
        Order order = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Commande non trouvée."));

        boolean isAdmin = Role.ROLE_ADMIN.equals(requester.getRole()) || Role.ROLE_FINANCIAL_MANAGER.equals(requester.getRole());
        boolean isBuyer = order.getBuyer() != null && order.getBuyer().getId().equals(requester.getId());
        boolean isSeller = order.getSeller() != null && order.getSeller().getId().equals(requester.getId());
        if (!isAdmin && !isBuyer && !isSeller) {
            throw new AccessDeniedException("Accès refusé à cette commande.");
        }

        Payment payment = paymentRepository.findByOrderId(order.getId())
                .orElseThrow(() -> new IllegalArgumentException("Paiement introuvable pour cette commande."));

        if (payment.getProviderMode() == PaymentProviderMode.WAVE_MANUAL) {
            return PaymentDto.fromEntity(payment);
        }

        if (payment.getStatus() == PaymentStatus.INITIATED && payment.getPaytechToken() != null && !payment.getPaytechToken().isBlank()) {
            PaymentGateway.PaymentStatusResult statusResult = paymentGateway.getPaymentStatus(payment.getPaytechToken());
            if (statusResult.found() && statusResult.status() != null) {
                String st = statusResult.status().toLowerCase();
                if ("complete".equals(st) || "completed".equals(st) || "paid".equals(st) || "success".equals(st)) {
                    if (statusResult.amount() == null || statusResult.amount().compareTo(order.getTotalAmount()) == 0) {
                        finalizePaidOrder(order, payment, payment.getPaytechToken());
                    }
                } else if ("canceled".equals(st) || "cancelled".equals(st) || "failed".equals(st) || "expired".equals(st)) {
                    payment.setStatus(PaymentStatus.FAILED);
                    paymentRepository.save(payment);
                    if (systemErrorTracker != null) {
                        systemErrorTracker.recordError(
                                SystemErrorTracker.LEVEL_ERROR,
                                "PAYMENT_FAILED",
                                "PaymentService",
                                "Paiement échoué ou expiré (" + st + ") pour la commande " + order.getOrderNumber(),
                                order.getOrderNumber()
                        );
                    }
                    if (maintainerAlertService != null) {
                        maintainerAlertService.recordPaymentFailure(
                                order.getOrderNumber(),
                                "Vérification statut PayTech: " + st,
                                order.getOrderNumber()
                        );
                    }
                }
            }
        }

        return PaymentDto.fromEntity(payment);
    }

    /**
     * Finalise une commande payée sous verrou pessimiste anti-double-vente et enregistre le grand livre.
     */
    @Transactional
    public void finalizePaidOrder(Order order, Payment payment, String token) {
        if (payment.getStatus() == PaymentStatus.SUCCESS) {
            return;
        }

        OrderStateMachine.validateTransition(order.getStatus(), OrderStatus.PAID_ESCROW_LOCKED);

        // Verrou atomique en base anti-double-vente (SEC-09)
        lockAndMarkProductsSold(order);

        payment.setStatus(PaymentStatus.SUCCESS);
        payment.setEscrowStatus(EscrowStatus.LOCKED);
        payment.setPaymentDate(LocalDateTime.now());
        if (token != null && !token.isBlank()) {
            payment.setPaytechToken(token);
        }
        paymentRepository.save(payment);

        order.setStatus(OrderStatus.PAID_ESCROW_LOCKED);
        orderRepository.save(order);

        ledgerService.recordPaymentReceived(order, payment.getTransactionReference());

        deliveryRepository.findByOrderId(order.getId()).ifPresent(d -> {
            d.setStatus(DeliveryStatus.PICKED_UP);
            deliveryRepository.save(d);
        });

        String productTitle = order.getProduct() != null ? order.getProduct().getTitle() : "votre commande";
        Map<String, String> paymentVars = Map.of(
                "amount", String.valueOf(order.getTotalAmount()),
                "productTitle", productTitle,
                "orderNumber", order.getOrderNumber()
        );

        notificationService.createTemplatedNotification(
                order.getSeller(),
                "notif.payment.confirmed_seller",
                paymentVars,
                "Nouvelle vente confirmée !",
                "L'acheteur a réglé {amount} FCFA pour '{productTitle}'. Le paiement est conservé par ReVibe FliP jusqu'à confirmation de réception.",
                NotificationType.PAYMENT_CONFIRMED,
                "/seller"
        );

        notificationService.createTemplatedNotification(
                order.getBuyer(),
                "notif.payment.confirmed_buyer",
                paymentVars,
                "Paiement confirmé !",
                "Votre paiement de {amount} FCFA pour la commande {orderNumber} a été validé. Le vendeur prépare votre colis.",
                NotificationType.PAYMENT_CONFIRMED,
                "/orders/" + order.getId()
        );
    }

    /**
     * Déclenche la libération du séquestre vendeur selon le protocole sécurisé en 3 temps (SEC-03).
     *
     * <p>Règles de sécurité :</p>
     * <ul>
     *   <li>Ce point d'entrée n'est volontairement <b>PAS</b> annoté {@code @Transactional} afin que l'appel HTTP externe
     *       ne maintienne aucun verrou de base de données ni de connexion de pool ouverte.</li>
     *   <li>Temps 1 (en transaction) : Verrouille la commande et son paiement, valide les conditions (DELIVERED, pas de litige,
     *       payoutStatus NONE, téléphone présent), passe la commande à COMPLETED, le paiement à PROCESSING avec son identifiant
     *       unique {@code PAYOUT-{UUID}}, et valide le commit.</li>
     *   <li>Temps 2 (HORS transaction) : Appel au prestataire PayTech avec l'identifiant persisté. Toute exception est gérée comme un refus.</li>
     *   <li>Temps 3 (en transaction sous verrou) : Si toujours PROCESSING : si accepté -> séquestre RELEASED_TO_SELLER et grand livre ;
     *       si refusé -> MANUAL_REQUIRED sans écriture grand livre. Si déjà COMPLETED (IPN reçu avant) -> ne pas écraser COMPLETED,
     *       séquestre RELEASED_TO_SELLER et grand livre idempotent.</li>
     * </ul>
     *
     * @param orderId Identifiant de la commande dont le séquestre doit être libéré.
     */
    public void releaseFundsToSeller(Long orderId) {
        if (orderId == null) {
            return;
        }

        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Commande introuvable."));

        if (order.getStatus() == OrderStatus.DISPUTED || disputeRepository.existsByOrderIdAndStatusIn(orderId,
                java.util.Set.of(DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW, DisputeStatus.INFO_REQUESTED))) {
            throw new IllegalStateException("Libération impossible : un litige actif concerne cette commande.");
        }

        Payment payment = paymentRepository.findByOrderId(orderId).orElse(null);
        if (payment != null && (payment.getProviderMode() == PaymentProviderMode.WAVE_MANUAL
                || payment.getProviderMode() == PaymentProviderMode.WAVE_API)) {
            sellerPayoutService.createPayoutRequestOnReceiptConfirmed(order);
            return;
        }

        // SEC-03 : Temps 1 (transactionnel) : verrouillage, contrôles et persistance préalable du statut PROCESSING
        java.util.Optional<EscrowReleaseOperations.PayoutPreparation> prepOpt = escrowReleaseOperations.prepareAndLockPayout(orderId);
        if (prepOpt.isEmpty()) {
            return;
        }

        EscrowReleaseOperations.PayoutPreparation prep = prepOpt.get();

        // SEC-03 : Temps 2 (HORS transaction) : appel HTTP externe sans verrou de base de données
        String serviceName = mapTransferService(prep.paymentMethod());
        PaymentGateway.TransferResult transferResult;
        try {
            transferResult = paymentGateway.initiateTransfer(
                    new PaymentGateway.TransferRequest(
                            prep.amount(),
                            prep.recipientPhone(),
                            serviceName,
                            prep.payoutReference()
                    )
            );
        } catch (Exception ex) {
            log.warn("Erreur d'initiation de virement pour ref={}: {}",
                    sanitizeAndTruncateRef(prep.payoutReference()), ex.getMessage());
            if (systemErrorTracker != null) {
                systemErrorTracker.recordError(
                        SystemErrorTracker.LEVEL_CRITICAL,
                        "PAYTECH_TRANSFER",
                        "PaymentService",
                        "Passerelle de virement inaccessible pour commande " + prep.orderNumber() + ": " + ex.getMessage(),
                        sanitizeAndTruncateRef(prep.payoutReference())
                );
            }
            if (maintainerAlertService != null) {
                maintainerAlertService.recordServiceDown(
                        "PAYTECH_TRANSFER",
                        "Erreur d'appel virement vendeur: " + ex.getMessage(),
                        sanitizeAndTruncateRef(prep.payoutReference())
                );
            }
            transferResult = new PaymentGateway.TransferResult(false, prep.payoutReference(), "FAILED", ex.getMessage());
        }

        // SEC-03 : Temps 3 (transactionnel) : finalisation du résultat sous verrou sans écraser payoutReference
        escrowReleaseOperations.finalizePayout(prep.orderId(), prep.payoutReference(), transferResult.accepted());
    }

    /**
     * Surcharge acceptant l'entité Order pour compatibilité avec le reste de l'application.
     */
    public void releaseFundsToSeller(Order order) {
        if (order != null && order.getId() != null) {
            releaseFundsToSeller(order.getId());
        }
    }

    /**
     * Traite le retour asynchrone (IPN) de virement vendeur transmis par PayTech.
     *
     * <p>Règle : Seul un virement à l'état {@link PayoutStatus#PROCESSING} peut changer d'état par ce canal.
     * Les virements dans un état initial (PENDING), d'intervention (MANUAL_REQUIRED) ou terminaux (COMPLETED, FAILED)
     * ne peuvent en aucun cas être modifiés via cet endpoint.
     * <p>Pourquoi : Empêcher le contournement des blocages manuels (ex: absence de numéro ou litige),
     * la réactivation frauduleuse d'un virement échoué et les attaques par rejeu sur des virements déjà clos.
     * Hypothèse de travail (à confirmer avec le prestataire) : le prestataire transmet la référence externe ainsi que l'issue finale (success/completed ou failed/canceled).
     *
     * @param externalId Référence externe du virement (ex: PAYOUT-RF-...)
     * @param status Statut renvoyé par le prestataire
     */
    @Transactional
    public void handleTransferIpn(String externalId, String status) {
        if (externalId == null || externalId.isBlank()) {
            // SEC-02 : Ignorer les requêtes sans référence externe pour éviter les requêtes SQL invalides
            log.warn("Transfer IPN ignoré : référence externe absente ou vide.");
            return;
        }

        String sanitizedRef = sanitizeAndTruncateRef(externalId);

        Payment payment = paymentRepository.findByPayoutReference(externalId.trim()).orElse(null);
        if (payment == null) {
            // SEC-02 : Tracer les références introuvables sans divulguer la référence complète dans les logs
            log.warn("Transfer IPN ignoré : référence inconnue (ref: {}).", sanitizedRef);
            return;
        }

        // SEC-02 : Règle d'or : seul un virement en cours (PROCESSING) est autorisé à transiter vers un état terminal
        if (payment.getPayoutStatus() != PayoutStatus.PROCESSING) {
            log.warn("Transfer IPN ignoré : transition interdite depuis l'état {} (ref: {}).",
                    payment.getPayoutStatus(), sanitizedRef);
            return;
        }

        if (status == null || status.isBlank()) {
            // SEC-02 : Un statut vide ne doit provoquer aucune transition d'état
            log.warn("Transfer IPN ignoré : statut manquant ou vide (ref: {}).", sanitizedRef);
            return;
        }

        // SEC-02 : Remplacement de tous les caractères de contrôle (\p{Cntrl}) pour prévenir l'injection de logs
        String cleanStatus = status.replaceAll("[\\p{Cntrl}]", " ").trim();
        String normalizedStatus = cleanStatus.toLowerCase();
        boolean isSuccess = "success".equals(normalizedStatus) || "completed".equals(normalizedStatus);
        boolean isFailed = "failed".equals(normalizedStatus) || "canceled".equals(normalizedStatus);

        if (!isSuccess && !isFailed) {
            // SEC-02 : Tronquer le statut inconnu à 32 caractères dans le journal
            String truncatedStatus = cleanStatus.length() > 32 ? cleanStatus.substring(0, 32) + "..." : cleanStatus;
            log.warn("Transfer IPN ignoré : statut inconnu '{}' (ref: {}).", truncatedStatus, sanitizedRef);
            return;
        }

        if (isSuccess) {
            // SEC-02 : Clôture du versement vendeur avec horodatage de validation
            payment.setPayoutStatus(PayoutStatus.COMPLETED);
            payment.setPayoutDate(LocalDateTime.now());
            paymentRepository.save(payment);
            log.info("Virement vendeur confirmé avec succès via IPN (ref: {}).", sanitizedRef);

            // Point d'intégration : notifier le vendeur du succès du versement des fonds (SMS / notification in-app)
        } else {
            // SEC-02 : Enregistrement de l'échec de versement sans modifier le statut de la commande
            payment.setPayoutStatus(PayoutStatus.FAILED);
            paymentRepository.save(payment);
            log.warn("Virement vendeur marqué comme échoué via IPN (ref: {}).", sanitizedRef);
            if (systemErrorTracker != null) {
                systemErrorTracker.recordError(
                        SystemErrorTracker.LEVEL_ERROR,
                        "PAYMENT_PAYOUT",
                        "TransferIPN",
                        "Échec virement vendeur confirmé par IPN (ref: " + sanitizedRef + ").",
                        sanitizedRef
                );
            }
            if (maintainerAlertService != null) {
                maintainerAlertService.recordPaymentFailure(
                        sanitizedRef,
                        "IPN Transfert FAILED",
                        sanitizedRef
                );
            }
        }

        // Point d'intégration : rapprochement périodique des virements restés bloqués en PROCESSING via l'API du prestataire si elle existe (à confirmer dans sa documentation)
    }

    /**
     * Nettoie et tronque une référence externe pour les journaux d'audit.
     * Conserve les 8 derniers caractères précédés de « ... » afin d'identifier la transaction
     * sans exposer l'identifiant complet et sans permettre d'injection de logs (CRLF).
     *
     * @param ref Référence externe brute
     * @return Référence assainie et tronquée (ex: "...abcd1234") ou "N/A"
     */
    public static String sanitizeAndTruncateRef(String ref) {
        if (ref == null) return "N/A";
        // SEC-02 : Remplacement de tous les caractères de contrôle (\p{Cntrl}) pour bloquer l'injection de log (CRLF)
        String sanitized = ref.replaceAll("[\\p{Cntrl}]", " ").trim();
        return sanitized.length() > 8 ? "..." + sanitized.substring(sanitized.length() - 8) : sanitized;
    }

    @Transactional
    public void recordOrderRefund(Order order) {
        Payment payment = paymentRepository.findByOrderId(order.getId()).orElse(null);
        if (payment == null || payment.getStatus() != PaymentStatus.SUCCESS) {
            return;
        }
        if (payment.getEscrowStatus() == EscrowStatus.REFUNDED_TO_BUYER) {
            return;
        }
        payment.setEscrowStatus(EscrowStatus.REFUNDED_TO_BUYER);
        payment.setStatus(PaymentStatus.REFUNDED);
        payment.setPayoutStatus(PayoutStatus.NONE);
        paymentRepository.save(payment);
        ledgerService.recordRefund(order, payment.getTransactionReference(), order.getTotalAmount());
    }

    private void ensureProductsAvailableForSale(Order order) {
        if (order.getProduct() != null) {
            Product p = productRepository.findByIdForUpdate(order.getProduct().getId())
                    .orElseThrow(() -> new IllegalStateException("Article introuvable."));
            if (p.getStatus() == ProductStatus.SOLD) {
                throw new IllegalStateException("Cet article a déjà été vendu.");
            }
        }
        if (order.getItems() != null) {
            for (OrderItem item : order.getItems()) {
                if (item.getProduct() != null) {
                    Product p = productRepository.findByIdForUpdate(item.getProduct().getId())
                            .orElseThrow(() -> new IllegalStateException("Article introuvable."));
                    if (p.getStatus() == ProductStatus.SOLD) {
                        throw new IllegalStateException("Un des articles de la commande a déjà été vendu.");
                    }
                }
            }
        }
    }

    private void lockAndMarkProductsSold(Order order) {
        java.util.Set<Long> processedProductIds = new java.util.LinkedHashSet<>();
        if (order.getProduct() != null && processedProductIds.add(order.getProduct().getId())) {
            int updated = productRepository.markSoldIfNotSold(order.getProduct().getId());
            if (updated == 0) {
                throw new IllegalStateException("Conflit : cet article a déjà été vendu sur une autre commande.");
            }
        }
        if (order.getItems() != null) {
            for (OrderItem item : order.getItems()) {
                if (item.getProduct() != null && processedProductIds.add(item.getProduct().getId())) {
                    int updated = productRepository.markSoldIfNotSold(item.getProduct().getId());
                    if (updated == 0) {
                        throw new IllegalStateException("Conflit : l'article '" + item.getProduct().getTitle() + "' a déjà été vendu.");
                    }
                }
            }
        }
    }

    private void reserveProductsForSubmittedProof(Order order, boolean alreadyReservedByThisOrder) {
        java.util.Set<Long> productIds = new java.util.LinkedHashSet<>();
        if (order.getProduct() != null) {
            productIds.add(order.getProduct().getId());
        }
        if (order.getItems() != null) {
            for (OrderItem item : order.getItems()) {
                if (item.getProduct() != null) {
                    productIds.add(item.getProduct().getId());
                }
            }
        }
        for (Long pid : productIds) {
            Product p = productRepository.findByIdForUpdate(pid)
                    .orElseThrow(() -> new IllegalStateException("Article introuvable."));
            if (p.getStatus() == ProductStatus.SOLD) {
                throw new IllegalStateException("Cet article a déjà été vendu à un autre acheteur.");
            }
            if (p.getStatus() == ProductStatus.ACTIVE) {
                int reserved = productRepository.reserveProductIfActive(pid);
                if (reserved == 0) {
                    throw new IllegalStateException("Cet article vient d'être réservé ou vendu par un autre acheteur.");
                }
                p.setStatus(ProductStatus.RESERVED);
            } else if (p.getStatus() == ProductStatus.RESERVED) {
                if (!alreadyReservedByThisOrder) {
                    throw new IllegalStateException("Cet article est actuellement réservé par un autre acheteur.");
                }
            } else {
                throw new IllegalStateException("Cet article n'est plus disponible à l'achat.");
            }
        }
    }

    private void releaseReservedProducts(Order order) {
        if (order.getProduct() != null && order.getProduct().getStatus() == ProductStatus.RESERVED) {
            order.getProduct().setStatus(ProductStatus.ACTIVE);
            productRepository.save(order.getProduct());
        }
        if (order.getItems() != null) {
            for (OrderItem item : order.getItems()) {
                if (item.getProduct() != null && item.getProduct().getStatus() == ProductStatus.RESERVED) {
                    item.getProduct().setStatus(ProductStatus.ACTIVE);
                    productRepository.save(item.getProduct());
                }
            }
        }
    }

    private String mapTransferService(PaymentMethod method) {
        if (method == null) return "Orange Money Senegal";
        return switch (method) {
            case WAVE -> "Wave Senegal";
            case ORANGE_MONEY -> "Orange Money Senegal";
            case FREE_MONEY -> "Free Money Senegal";
        };
    }

    public PaymentDto getPaymentByOrderId(Long orderId, User requester) {
        Payment payment = paymentRepository.findByOrderId(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Paiement introuvable pour cette commande."));
        Order order = payment.getOrder();
        boolean isStaff = Role.ROLE_ADMIN.equals(requester.getRole()) || Role.ROLE_FINANCIAL_MANAGER.equals(requester.getRole());
        boolean isBuyer = order.getBuyer() != null && order.getBuyer().getId().equals(requester.getId());
        boolean isSeller = order.getSeller() != null && order.getSeller().getId().equals(requester.getId());
        if (!isStaff && !isBuyer && !isSeller) {
            throw new AccessDeniedException("Accès refusé aux informations de paiement de cette commande.");
        }
        return PaymentDto.fromEntity(payment);
    }

    @Transactional(readOnly = true)
    public WavePaymentConfigDto getWavePaymentConfig() {
        return getWavePaymentConfig(null, null);
    }

    @Transactional(readOnly = true)
    public WavePaymentConfigDto getWavePaymentConfig(BigDecimal amount, String orderNumber) {
        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc().orElse(null);
        String merchantName = manualWaveProvider.resolveMerchantName(setting);
        String merchantPhone = manualWaveProvider.resolveMerchantPhone(setting);
        String instructions = manualWaveProvider.resolveCustomInstructions(setting);
        String paymentLink = manualWaveProvider.resolvePaymentLink(amount, orderNumber);
        String currency = (setting != null && setting.getCurrency() != null && !setting.getCurrency().isBlank())
                ? setting.getCurrency().trim()
                : "FCFA";

        return WavePaymentConfigDto.builder()
                .providerMode(resolveActiveWaveMode().name())
                .merchantName(merchantName)
                .merchantPhone(merchantPhone)
                .instructions(instructions)
                .currency(currency)
                .paymentLink(paymentLink)
                .waveLinkAvailable(paymentLink != null && !paymentLink.isBlank())
                .build();
    }

    /**
     * Permet à l'acheteur de soumettre la référence de son paiement Wave (et une capture facultative).
     * Une capture d'écran ne confirme jamais automatiquement un paiement : le statut passe à PENDING_VERIFICATION.
     */
    @Transactional
    public PaymentDto submitManualWaveProof(Long orderId, SubmitWaveProofRequest request, User buyer) {
        Order order = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Commande introuvable."));

        if (buyer == null || order.getBuyer() == null || !order.getBuyer().getId().equals(buyer.getId())) {
            throw new AccessDeniedException("Seul l'acheteur propriétaire de cette commande peut déclarer un paiement Wave.");
        }

        if (order.getStatus() == OrderStatus.CANCELLED || order.getStatus() == OrderStatus.EXPIRED || order.getStatus() == OrderStatus.COMPLETED) {
            throw new IllegalStateException("Cette commande n'est plus ouverte au paiement (statut : " + order.getStatus() + ").");
        }

        Payment payment = paymentRepository.findByOrderIdForUpdate(order.getId())
                .orElseGet(() -> Payment.builder()
                        .order(order)
                        .paymentMethod(PaymentMethod.WAVE)
                        .providerMode(PaymentProviderMode.WAVE_MANUAL)
                        .transactionReference(order.getOrderNumber())
                        .amount(order.getTotalAmount())
                        .validationFee(order.getValidationFee())
                        .status(PaymentStatus.INITIATED)
                        .escrowStatus(EscrowStatus.LOCKED)
                        .build());

        if (payment.getStatus() == PaymentStatus.SUCCESS || payment.getStatus() == PaymentStatus.REFUNDED) {
            throw new IllegalStateException("Ce paiement a déjà été confirmé ou remboursé.");
        }

        String rawWaveRef = request.getWaveTransactionReference() != null ? request.getWaveTransactionReference().trim() : "";
        String cleanWaveRef = null;
        if (!rawWaveRef.isEmpty()) {
            cleanWaveRef = rawWaveRef.replaceAll("\\s+", "").toUpperCase(java.util.Locale.ROOT);
            if (cleanWaveRef.length() < 6) {
                throw new IllegalArgumentException("Si vous indiquez une référence Wave, elle doit contenir au moins 6 caractères.");
            }
            assertWaveReferenceAvailable(cleanWaveRef, order.getId());
        }

        String resolvedPayerPhone = (request.getPayerPhoneNumber() != null && !request.getPayerPhoneNumber().isBlank())
                ? request.getPayerPhoneNumber().trim()
                : (payment.getPayerPhoneNumber() != null && !payment.getPayerPhoneNumber().isBlank()
                    ? payment.getPayerPhoneNumber().trim()
                    : (order.getDeliveryPhone() != null && !order.getDeliveryPhone().isBlank()
                        ? order.getDeliveryPhone().trim()
                        : buyer.getPhone()));

        if (cleanWaveRef == null && (resolvedPayerPhone == null || resolvedPayerPhone.isBlank())) {
            throw new IllegalArgumentException("Indiquez votre numéro Wave payeur ou votre référence de transaction Wave.");
        }

        // Réserver atomiquement le(s) article(s) uniquement au moment où l'acheteur déclare son paiement Wave
        boolean alreadyReservedByThisOrder = payment.getStatus() == PaymentStatus.PENDING_VERIFICATION
                || payment.getStatus() == PaymentStatus.INFO_REQUESTED
                || payment.getStatus() == PaymentStatus.FUNDS_VERIFIED
                || order.getChatOfferId() != null;
        reserveProductsForSubmittedProof(order, alreadyReservedByThisOrder);

        // Renouveler la fenêtre de réservation (24h) à la soumission de la preuve afin que le scheduler n'expire pas la commande pendant la vérification
        order.setReservationExpiresAt(LocalDateTime.now().plusHours(24));
        orderRepository.save(order);

        payment.setProviderMode(PaymentProviderMode.WAVE_MANUAL);
        payment.setPaymentMethod(PaymentMethod.WAVE);
        payment.setTransactionReference(order.getOrderNumber());
        if (cleanWaveRef != null) {
            payment.setWaveTransactionReference(cleanWaveRef);
        }
        if (request.getProofImageUrl() != null && !request.getProofImageUrl().isBlank()) {
            payment.setProofImageUrl(request.getProofImageUrl().trim());
        }
        if (resolvedPayerPhone != null && !resolvedPayerPhone.isBlank()) {
            payment.setPayerPhoneNumber(resolvedPayerPhone);
        }
        payment.setProofSubmittedAt(LocalDateTime.now());
        payment.setStatus(PaymentStatus.PENDING_VERIFICATION);
        payment.setCollectedAmount(null);
        payment.setFundsCollectedById(null);
        payment.setFundsCollectedByName(null);
        payment.setFundsCollectedAt(null);
        payment.setValidatedById(null);
        payment.setValidatedByName(null);
        payment.setValidatedAt(null);
        payment.setRejectionReason(null);
        payment.setInfoRequestMessage(null);
        if (request.getBuyerNotes() != null && !request.getBuyerNotes().isBlank()) {
            payment.setVerificationNotes("Note acheteur : " + request.getBuyerNotes().trim());
        }

        Payment saved = paymentRepository.save(payment);

        String refSummary = cleanWaveRef != null ? "Réf. " + cleanWaveRef : "Tél. Wave " + resolvedPayerPhone;

        financialJournalService.recordOperation(
                FinancialOperationType.PAYMENT_SUBMITTED,
                saved.getAmount(),
                order,
                saved,
                buyer,
                PaymentStatus.PENDING_VERIFICATION.name(),
                cleanWaveRef,
                "Déclaration de paiement Wave transmise pour la commande " + order.getOrderNumber() + " (" + refSummary + ", en attente de vérification)",
                request.getBuyerNotes(),
                null
        );

        notificationService.createNotification(
                buyer,
                "Paiement en attente de vérification",
                "Votre déclaration de paiement Wave (" + refSummary + ") pour la commande " + order.getOrderNumber()
                        + " a bien été enregistrée. L'administrateur vérifie la réception sur Wave Business.",
                NotificationType.PAYMENT_PENDING_VERIFICATION,
                "/orders/" + order.getId()
        );

        financialJournalService.notifyFinanceAndAdmins(
                java.util.Set.of(Role.ROLE_FINANCIAL_MANAGER, Role.ROLE_ADMIN),
                NotificationType.PAYMENT_PENDING_VERIFICATION,
                "Nouveau paiement Wave à confirmer",
                buyer.getFullName() + " (" + resolvedPayerPhone + ") déclare avoir payé "
                        + saved.getAmount().toPlainString() + " FCFA (" + refSummary + ") pour la commande " + order.getOrderNumber() + ".",
                "/finance?tab=payments"
        );

        return PaymentDto.fromEntity(saved);
    }

    private void assertFinanceVerifier(User verifier, Order order) {
        if (verifier == null || (verifier.getRole() != Role.ROLE_FINANCIAL_MANAGER && verifier.getRole() != Role.ROLE_ADMIN)) {
            throw new AccessDeniedException("Seul un Gestionnaire financier ou un Administrateur peut effectuer cette opération.");
        }
        if (order.getBuyer() != null && order.getBuyer().getId().equals(verifier.getId())) {
            throw new AccessDeniedException("Sécurité : un utilisateur ne peut jamais vérifier ou confirmer lui-même son propre paiement.");
        }
    }

    private void assertWaveReferenceAvailable(String waveRef, Long currentOrderId) {
        paymentRepository.findByWaveTransactionReferenceIgnoreCase(waveRef).ifPresent(other -> {
            if (!other.getOrder().getId().equals(currentOrderId)
                    && other.getStatus() != PaymentStatus.REJECTED
                    && other.getStatus() != PaymentStatus.FAILED) {
                throw new IllegalStateException("Cette référence Wave (" + waveRef + ") est déjà associée à une autre commande.");
            }
        });
    }

    private BigDecimal resolveAndVerifyCollectedAmount(VerifyPaymentDecisionRequest request, Payment payment) {
        BigDecimal collected = (request != null && request.getCollectedAmount() != null)
                ? request.getCollectedAmount()
                : payment.getAmount();
        if (collected == null || collected.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Le montant constaté sur Wave Business doit être positif.");
        }
        if (payment.getAmount() != null && collected.compareTo(payment.getAmount()) != 0) {
            throw new IllegalArgumentException(
                    "Le montant constaté sur Wave (" + collected.toPlainString()
                            + " FCFA) ne correspond pas au montant attendu (" + payment.getAmount().toPlainString() + " FCFA)."
            );
        }
        return collected;
    }

    /**
     * Étape 1 (comptable) : récupération & vérification des fonds reçus sur Wave Business (FUNDS_VERIFIED).
     */
    @Transactional
    public AdminPaymentDto verifyManualWaveFunds(Long paymentId, VerifyPaymentDecisionRequest request, User verifier) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new IllegalArgumentException("Paiement introuvable."));

        Order order = orderRepository.findByIdForUpdate(payment.getOrder().getId())
                .orElseThrow(() -> new IllegalStateException("Commande associée introuvable."));

        assertFinanceVerifier(verifier, order);

        if (payment.getStatus() == PaymentStatus.SUCCESS) {
            throw new IllegalStateException("Ce paiement a déjà été validé définitivement.");
        }
        if (payment.getStatus() == PaymentStatus.FUNDS_VERIFIED) {
            return AdminPaymentDto.fromEntity(payment);
        }
        if (payment.getStatus() != PaymentStatus.PENDING_VERIFICATION
                && payment.getStatus() != PaymentStatus.INFO_REQUESTED
                && payment.getStatus() != PaymentStatus.INITIATED) {
            throw new IllegalStateException("Les fonds ne peuvent pas être vérifiés depuis le statut : " + payment.getStatus() + ".");
        }

        if (request != null && request.getVerifiedWaveReference() != null && !request.getVerifiedWaveReference().isBlank()) {
            String ref = request.getVerifiedWaveReference().trim();
            assertWaveReferenceAvailable(ref, order.getId());
            payment.setWaveTransactionReference(ref);
        }

        BigDecimal collected = resolveAndVerifyCollectedAmount(request, payment);
        LocalDateTime now = LocalDateTime.now();

        payment.setStatus(PaymentStatus.FUNDS_VERIFIED);
        payment.setCollectedAmount(collected);
        payment.setFundsCollectedById(verifier.getId());
        payment.setFundsCollectedByName(verifier.getFullName());
        payment.setFundsCollectedAt(now);
        payment.setVerifiedById(verifier.getId());
        payment.setVerifiedByName(verifier.getFullName());
        payment.setVerifiedAt(now);
        if (request != null && request.getMessage() != null && !request.getMessage().isBlank()) {
            payment.setVerificationNotes(request.getMessage().trim());
        }
        payment.setRejectionReason(null);
        payment.setInfoRequestMessage(null);

        Payment saved = paymentRepository.save(payment);

        financialJournalService.recordOperation(
                FinancialOperationType.PAYMENT_FUNDS_VERIFIED,
                collected,
                order,
                saved,
                verifier,
                PaymentStatus.FUNDS_VERIFIED.name(),
                saved.getWaveTransactionReference(),
                "Étape 1 : fonds récupérés et vérifiés sur Wave Business pour la commande " + order.getOrderNumber(),
                request != null ? request.getMessage() : null,
                null
        );

        adminService.logAdminAction(
                verifier,
                "FINANCE_PAYMENT_FUNDS_VERIFIED",
                "PAYMENT",
                String.valueOf(saved.getId()),
                "Fonds Wave vérifiés pour commande " + order.getOrderNumber() + " (" + collected + " FCFA)"
        );

        notificationService.createNotification(
                order.getBuyer(),
                "Fonds Wave vérifiés",
                "Les fonds de votre commande " + order.getOrderNumber()
                        + " ont été constatés sur Wave Business. Validation finale en cours.",
                NotificationType.PAYMENT_FUNDS_VERIFIED,
                "/orders/" + order.getId()
        );

        return AdminPaymentDto.fromEntity(saved);
    }

    /**
     * Étape 2 : Validation définitive d'un paiement après vérification des fonds sur Wave Business.
     * Un utilisateur ne peut jamais confirmer son propre paiement.
     */
    @Transactional
    public AdminPaymentDto confirmManualWavePayment(Long paymentId, VerifyPaymentDecisionRequest request, User verifier) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new IllegalArgumentException("Paiement introuvable."));

        Order order = orderRepository.findByIdForUpdate(payment.getOrder().getId())
                .orElseThrow(() -> new IllegalStateException("Commande associée introuvable."));

        assertFinanceVerifier(verifier, order);

        if (payment.getStatus() == PaymentStatus.SUCCESS) {
            return AdminPaymentDto.fromEntity(payment);
        }

        if (payment.getStatus() != PaymentStatus.FUNDS_VERIFIED
                && payment.getStatus() != PaymentStatus.PENDING_VERIFICATION
                && payment.getStatus() != PaymentStatus.INFO_REQUESTED
                && payment.getStatus() != PaymentStatus.INITIATED) {
            throw new IllegalStateException("Ce paiement ne peut pas être confirmé depuis le statut : " + payment.getStatus() + ".");
        }

        if (request != null && request.getVerifiedWaveReference() != null && !request.getVerifiedWaveReference().isBlank()) {
            String ref = request.getVerifiedWaveReference().trim();
            assertWaveReferenceAvailable(ref, order.getId());
            payment.setWaveTransactionReference(ref);
        }

        LocalDateTime now = LocalDateTime.now();
        if (payment.getFundsCollectedAt() == null) {
            BigDecimal collected = resolveAndVerifyCollectedAmount(request, payment);
            payment.setCollectedAmount(collected);
            payment.setFundsCollectedById(verifier.getId());
            payment.setFundsCollectedByName(verifier.getFullName());
            payment.setFundsCollectedAt(now);
        }

        payment.setVerifiedById(verifier.getId());
        payment.setVerifiedByName(verifier.getFullName());
        payment.setVerifiedAt(now);
        payment.setValidatedById(verifier.getId());
        payment.setValidatedByName(verifier.getFullName());
        payment.setValidatedAt(now);
        if (request != null && request.getMessage() != null && !request.getMessage().isBlank()) {
            payment.setVerificationNotes(request.getMessage().trim());
        }
        payment.setRejectionReason(null);
        payment.setInfoRequestMessage(null);

        finalizePaidOrder(order, payment, null);

        financialJournalService.recordOperation(
                FinancialOperationType.PAYMENT_CONFIRMED,
                payment.getAmount(),
                order,
                payment,
                verifier,
                PaymentStatus.SUCCESS.name(),
                payment.getWaveTransactionReference(),
                "Paiement Wave vérifié et confirmé pour la commande " + order.getOrderNumber() + " (fonds affectés en attente de livraison)",
                request != null ? request.getMessage() : null,
                null
        );

        financialJournalService.recordOperation(
                FinancialOperationType.PLATFORM_COMMISSION,
                order.getPlatformCommission(),
                order,
                payment,
                verifier,
                "LOCKED",
                payment.getWaveTransactionReference(),
                "Commission RevibeFlip (" + order.getCommissionRateApplied() + " %) calculée sur commande " + order.getOrderNumber(),
                null,
                null
        );

        if (order.getValidationFee() != null && order.getValidationFee().compareTo(BigDecimal.ZERO) > 0) {
            financialJournalService.recordOperation(
                    FinancialOperationType.VALIDATION_FEE,
                    order.getValidationFee(),
                    order,
                    payment,
                    verifier,
                    "RECORDED",
                    payment.getWaveTransactionReference(),
                    "Frais de validation (" + order.getValidationFeeRateApplied() + " %) enregistrés sur commande " + order.getOrderNumber(),
                    null,
                    null
            );
        }

        adminService.logAdminAction(
                verifier,
                "FINANCE_PAYMENT_CONFIRMED",
                "PAYMENT",
                String.valueOf(payment.getId()),
                "Paiement Wave confirmé pour commande " + order.getOrderNumber() + " (" + payment.getAmount() + " FCFA)"
        );

        return AdminPaymentDto.fromEntity(payment);
    }

    /**
     * Rejet manuel d'un paiement Wave non retrouvé ou non conforme.
     */
    @Transactional
    public AdminPaymentDto rejectManualWavePayment(Long paymentId, VerifyPaymentDecisionRequest request, User verifier) {
        if (verifier == null || (verifier.getRole() != Role.ROLE_FINANCIAL_MANAGER && verifier.getRole() != Role.ROLE_ADMIN)) {
            throw new AccessDeniedException("Accès réservé au Gestionnaire financier ou à l'Administrateur.");
        }
        String reason = (request != null && request.getMessage() != null) ? request.getMessage().trim() : "";
        if (reason.isBlank()) {
            throw new IllegalArgumentException("Un motif de rejet explicite est obligatoire.");
        }

        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new IllegalArgumentException("Paiement introuvable."));

        Order order = orderRepository.findByIdForUpdate(payment.getOrder().getId())
                .orElseThrow(() -> new IllegalStateException("Commande associée introuvable."));

        if (order.getBuyer() != null && order.getBuyer().getId().equals(verifier.getId())) {
            throw new AccessDeniedException("Sécurité : action interdite sur votre propre paiement.");
        }

        if (payment.getStatus() == PaymentStatus.SUCCESS || payment.getStatus() == PaymentStatus.REFUNDED) {
            throw new IllegalStateException("Impossible de rejeter un paiement déjà confirmé ou remboursé.");
        }

        payment.setStatus(PaymentStatus.REJECTED);
        payment.setRejectionReason(reason);
        payment.setVerifiedById(verifier.getId());
        payment.setVerifiedByName(verifier.getFullName());
        payment.setVerifiedAt(LocalDateTime.now());
        Payment saved = paymentRepository.save(payment);

        // Libérer le(s) article(s) réservé(s) afin qu'ils redeviennent disponibles à la vente
        releaseReservedProducts(order);

        financialJournalService.recordOperation(
                FinancialOperationType.PAYMENT_REJECTED,
                saved.getAmount(),
                order,
                saved,
                verifier,
                PaymentStatus.REJECTED.name(),
                saved.getWaveTransactionReference(),
                "Paiement Wave rejeté pour commande " + order.getOrderNumber(),
                reason,
                null
        );

        adminService.logAdminAction(
                verifier,
                "FINANCE_PAYMENT_REJECTED",
                "PAYMENT",
                String.valueOf(saved.getId()),
                "Paiement Wave rejeté pour " + order.getOrderNumber() + " : " + reason
        );

        notificationService.createNotification(
                order.getBuyer(),
                "Paiement Wave non validé",
                "Votre déclaration de paiement pour la commande " + order.getOrderNumber()
                        + " n'a pas pu être validée : " + reason + ". Vous pouvez vérifier vos informations et soumettre à nouveau.",
                NotificationType.PAYMENT_REJECTED,
                "/orders/" + order.getId()
        );

        return AdminPaymentDto.fromEntity(saved);
    }

    /**
     * Demande d'informations complémentaires à l'acheteur avant validation du paiement Wave.
     */
    @Transactional
    public AdminPaymentDto requestAdditionalPaymentInfo(Long paymentId, VerifyPaymentDecisionRequest request, User verifier) {
        if (verifier == null || (verifier.getRole() != Role.ROLE_FINANCIAL_MANAGER && verifier.getRole() != Role.ROLE_ADMIN)) {
            throw new AccessDeniedException("Accès réservé au Gestionnaire financier ou à l'Administrateur.");
        }
        String message = (request != null && request.getMessage() != null) ? request.getMessage().trim() : "";
        if (message.isBlank()) {
            throw new IllegalArgumentException("Veuillez préciser les informations complémentaires demandées.");
        }

        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new IllegalArgumentException("Paiement introuvable."));
        Order order = orderRepository.findByIdForUpdate(payment.getOrder().getId())
                .orElseThrow(() -> new IllegalStateException("Commande associée introuvable."));

        if (order.getBuyer() != null && order.getBuyer().getId().equals(verifier.getId())) {
            throw new AccessDeniedException("Sécurité : action interdite sur votre propre paiement.");
        }

        if (payment.getStatus() == PaymentStatus.SUCCESS || payment.getStatus() == PaymentStatus.REFUNDED) {
            throw new IllegalStateException("Impossible de demander des compléments : le paiement est déjà traité.");
        }

        payment.setStatus(PaymentStatus.INFO_REQUESTED);
        payment.setInfoRequestMessage(message);
        payment.setVerifiedById(verifier.getId());
        payment.setVerifiedByName(verifier.getFullName());
        payment.setVerifiedAt(LocalDateTime.now());
        Payment saved = paymentRepository.save(payment);

        financialJournalService.recordOperation(
                FinancialOperationType.PAYMENT_INFO_REQUESTED,
                saved.getAmount(),
                order,
                saved,
                verifier,
                PaymentStatus.INFO_REQUESTED.name(),
                saved.getWaveTransactionReference(),
                "Informations complémentaires demandées pour le paiement de la commande " + order.getOrderNumber(),
                message,
                null
        );

        notificationService.createNotification(
                order.getBuyer(),
                "Précision demandée sur votre paiement",
                "Le gestionnaire financier demande un complément pour la commande " + order.getOrderNumber() + " : " + message,
                NotificationType.PAYMENT_INFO_REQUESTED,
                "/orders/" + order.getId()
        );

        return AdminPaymentDto.fromEntity(saved);
    }

    @Transactional(readOnly = true)
    public Page<AdminPaymentDto> listPaymentsForFinance(PaymentStatus status, String query, Pageable pageable) {
        String cleanQuery = (query != null && !query.isBlank()) ? query.trim().toLowerCase() : null;
        List<Payment> all = (status != null)
                ? paymentRepository.findByStatusOrderByCreatedAtDesc(status)
                : paymentRepository.findAllByOrderByCreatedAtDesc();

        List<AdminPaymentDto> filtered = all.stream()
                .map(AdminPaymentDto::fromEntity)
                .filter(dto -> {
                    if (cleanQuery == null) return true;
                    return (dto.getOrderNumber() != null && dto.getOrderNumber().toLowerCase().contains(cleanQuery))
                            || (dto.getWaveTransactionReference() != null && dto.getWaveTransactionReference().toLowerCase().contains(cleanQuery))
                            || (dto.getBuyerName() != null && dto.getBuyerName().toLowerCase().contains(cleanQuery))
                            || (dto.getBuyerPhone() != null && dto.getBuyerPhone().toLowerCase().contains(cleanQuery))
                            || (dto.getSellerName() != null && dto.getSellerName().toLowerCase().contains(cleanQuery));
                })
                .toList();

        int start = (int) pageable.getOffset();
        int end = Math.min(start + pageable.getPageSize(), filtered.size());
        List<AdminPaymentDto> slice = start >= filtered.size() ? java.util.Collections.emptyList() : filtered.subList(start, end);
        return new PageImpl<>(slice, pageable, filtered.size());
    }
}
