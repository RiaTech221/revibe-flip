package com.revibeflip.service;

import com.revibeflip.dto.ContactUnlockDtos.*;
import com.revibeflip.dto.PayTechIpnPayload;
import com.revibeflip.entity.PlatformSetting;
import com.revibeflip.entity.Product;
import com.revibeflip.entity.SellerContactUnlock;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.ContactUnlockStatus;
import com.revibeflip.entity.enums.NotificationType;
import com.revibeflip.entity.enums.PlatformFeature;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.repository.PlatformSettingRepository;
import com.revibeflip.repository.ProductRepository;
import com.revibeflip.repository.SellerContactUnlockRepository;
import com.revibeflip.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Service gérant le déblocage payant (par défaut 500 FCFA) du numéro de téléphone d'un vendeur
 * via PayTech, garantissant qu'aucun numéro vendeur n'est exposé à l'acheteur avant paiement validé.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ContactUnlockService {

    public static final BigDecimal DEFAULT_UNLOCK_FEE = BigDecimal.valueOf(500);
    public static final String REFERENCE_PREFIX = "UNLOCK-";

    private final SellerContactUnlockRepository unlockRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final PlatformSettingRepository platformSettingRepository;
    private final PaymentGateway paymentGateway;
    private final NotificationService notificationService;

    @Autowired(required = false)
    private FeatureGuard featureGuard;

    @Autowired(required = false)
    private SystemErrorTracker systemErrorTracker;

    public BigDecimal getFeeAmount() {
        return platformSettingRepository.findFirstByOrderByIdAsc()
                .map(PlatformSetting::getSellerPhoneUnlockFee)
                .filter(fee -> fee != null && fee.compareTo(BigDecimal.ZERO) > 0)
                .orElse(DEFAULT_UNLOCK_FEE);
    }

    public boolean isSellerPhoneUnlockedForBuyer(Long buyerId, Long sellerId) {
        if (buyerId == null || sellerId == null) {
            return false;
        }
        if (buyerId.equals(sellerId)) {
            return true;
        }
        return unlockRepository.existsByBuyerIdAndSellerIdAndStatus(buyerId, sellerId, ContactUnlockStatus.UNLOCKED);
    }

    public Set<Long> getUnlockedSellerIdsForBuyer(Long buyerId) {
        if (buyerId == null) {
            return Set.of();
        }
        return new HashSet<>(unlockRepository.findUnlockedSellerIdsByBuyerId(buyerId, ContactUnlockStatus.UNLOCKED));
    }

    @Transactional(readOnly = true)
    public ContactUnlockStatusDto getStatusForSeller(Long sellerId, User viewer) {
        User seller = userRepository.findById(sellerId)
                .orElseThrow(() -> new IllegalArgumentException("Vendeur introuvable."));

        BigDecimal fee = getFeeAmount();
        boolean isSelf = viewer != null && viewer.getId().equals(sellerId);
        boolean isAdmin = viewer != null && Role.ROLE_ADMIN.equals(viewer.getRole());

        if (isSelf || isAdmin) {
            return ContactUnlockStatusDto.builder()
                    .sellerId(sellerId)
                    .sellerName(seller.getFullName())
                    .unlocked(true)
                    .sellerPhone(seller.getPhone())
                    .feeAmount(fee)
                    .currency("FCFA")
                    .status(ContactUnlockStatus.UNLOCKED)
                    .build();
        }

        if (viewer == null) {
            return ContactUnlockStatusDto.builder()
                    .sellerId(sellerId)
                    .sellerName(seller.getFullName())
                    .unlocked(false)
                    .sellerPhone(null)
                    .feeAmount(fee)
                    .currency("FCFA")
                    .build();
        }

        var unlockedOpt = unlockRepository.findFirstByBuyerIdAndSellerIdAndStatusOrderByCreatedAtDesc(
                viewer.getId(), sellerId, ContactUnlockStatus.UNLOCKED
        );
        if (unlockedOpt.isPresent()) {
            SellerContactUnlock u = unlockedOpt.get();
            return ContactUnlockStatusDto.builder()
                    .sellerId(sellerId)
                    .sellerName(seller.getFullName())
                    .unlocked(true)
                    .sellerPhone(seller.getPhone())
                    .feeAmount(fee)
                    .currency("FCFA")
                    .status(ContactUnlockStatus.UNLOCKED)
                    .unlockedAt(u.getUnlockedAt())
                    .build();
        }

        String pendingRef = unlockRepository.findFirstByBuyerIdAndSellerIdAndStatusOrderByCreatedAtDesc(
                        viewer.getId(), sellerId, ContactUnlockStatus.INITIATED
                )
                .map(SellerContactUnlock::getTransactionReference)
                .orElse(null);

        return ContactUnlockStatusDto.builder()
                .sellerId(sellerId)
                .sellerName(seller.getFullName())
                .unlocked(false)
                .sellerPhone(null)
                .feeAmount(fee)
                .currency("FCFA")
                .pendingReference(pendingRef)
                .status(pendingRef != null ? ContactUnlockStatus.INITIATED : null)
                .build();
    }

    @Transactional
    public ContactUnlockInitiationResponse initiateUnlock(InitiateContactUnlockRequest request, User buyer) {
        if (featureGuard != null) {
            featureGuard.assertEnabled(PlatformFeature.PAYMENT);
        }
        if (Boolean.TRUE.equals(buyer.getIsSuspended())) {
            throw new IllegalStateException("Votre compte est actuellement suspendu. Impossible d'effectuer un paiement.");
        }

        User seller = userRepository.findById(request.getSellerId())
                .orElseThrow(() -> new IllegalArgumentException("Vendeur introuvable."));

        if (seller.getId().equals(buyer.getId())) {
            throw new IllegalArgumentException("Vous consultez déjà votre propre numéro.");
        }
        if (Boolean.TRUE.equals(seller.getIsSuspended())) {
            throw new IllegalStateException("Ce compte vendeur est actuellement suspendu.");
        }
        if (seller.getPhone() == null || seller.getPhone().isBlank()) {
            throw new IllegalStateException("Ce vendeur n'a pas de numéro de téléphone enregistré.");
        }

        BigDecimal fee = getFeeAmount();

        // Déjà débloqué : ne jamais facturer deux fois
        var existingUnlocked = unlockRepository.findFirstByBuyerIdAndSellerIdAndStatusOrderByCreatedAtDesc(
                buyer.getId(), seller.getId(), ContactUnlockStatus.UNLOCKED
        );
        if (existingUnlocked.isPresent()) {
            SellerContactUnlock existing = existingUnlocked.get();
            return ContactUnlockInitiationResponse.builder()
                    .alreadyUnlocked(true)
                    .unlocked(true)
                    .sellerId(seller.getId())
                    .sellerPhone(seller.getPhone())
                    .unlockId(existing.getId())
                    .reference(existing.getTransactionReference())
                    .amount(fee)
                    .currency("XOF")
                    .build();
        }

        Product product = null;
        if (request.getProductId() != null) {
            product = productRepository.findById(request.getProductId()).orElse(null);
        }

        String reference = REFERENCE_PREFIX + UUID.randomUUID().toString().replace("-", "").substring(0, 14).toUpperCase();
        String customerPhone = (request.getPhoneNumber() != null && !request.getPhoneNumber().isBlank())
                ? request.getPhoneNumber().trim()
                : buyer.getPhone();

        PaymentGateway.PaymentInitiationResult result;
        try {
            result = paymentGateway.initiatePayment(
                    new PaymentGateway.PaymentInitiationRequest(
                            reference,
                            "Numéro du vendeur " + seller.getFullName(),
                            "Accès au numéro de téléphone vendeur (" + fee.longValue() + " FCFA)",
                            fee,
                            "XOF",
                            request.getPaymentMethod(),
                            "{\"type\":\"CONTACT_UNLOCK\",\"sellerId\":" + seller.getId() + ",\"buyerId\":" + buyer.getId() + "}",
                            customerPhone,
                            buyer.getFullName()
                    )
            );
        } catch (Exception ex) {
            if (systemErrorTracker != null) {
                systemErrorTracker.recordError(
                        SystemErrorTracker.LEVEL_ERROR,
                        "PAYTECH_GATEWAY",
                        "ContactUnlockService",
                        "Échec d'initiation PayTech pour déblocage numéro vendeur " + reference + ": " + ex.getMessage(),
                        reference
                );
            }
            throw ex;
        }

        SellerContactUnlock unlock = SellerContactUnlock.builder()
                .buyer(buyer)
                .seller(seller)
                .product(product)
                .conversationId(request.getConversationId())
                .transactionReference(reference)
                .paytechToken(result.token())
                .paymentMethod(request.getPaymentMethod())
                .payerPhoneNumber(customerPhone)
                .amount(fee)
                .currency("XOF")
                .status(ContactUnlockStatus.INITIATED)
                .gatewayResponsePayload(result.rawPayload())
                .build();

        SellerContactUnlock saved = unlockRepository.save(unlock);

        return ContactUnlockInitiationResponse.builder()
                .alreadyUnlocked(false)
                .unlocked(false)
                .sellerId(seller.getId())
                .sellerPhone(null)
                .unlockId(saved.getId())
                .reference(saved.getTransactionReference())
                .token(result.token())
                .redirectUrl(result.redirectUrl())
                .amount(fee)
                .currency("XOF")
                .build();
    }

    @Transactional
    public ContactUnlockStatusDto verifyUnlock(String reference, User requester) {
        SellerContactUnlock unlock = unlockRepository.findByTransactionReferenceForUpdate(reference)
                .orElseThrow(() -> new IllegalArgumentException("Demande de déblocage introuvable."));

        boolean isBuyer = unlock.getBuyer() != null && unlock.getBuyer().getId().equals(requester.getId());
        boolean isAdmin = Role.ROLE_ADMIN.equals(requester.getRole());
        if (!isBuyer && !isAdmin) {
            throw new AccessDeniedException("Accès refusé à cette transaction.");
        }

        if (unlock.getStatus() == ContactUnlockStatus.INITIATED
                && unlock.getPaytechToken() != null
                && !unlock.getPaytechToken().isBlank()) {
            PaymentGateway.PaymentStatusResult statusResult = paymentGateway.getPaymentStatus(unlock.getPaytechToken());
            if (statusResult.found() && statusResult.status() != null) {
                String st = statusResult.status().trim().toLowerCase();
                if ("complete".equals(st) || "completed".equals(st) || "paid".equals(st) || "success".equals(st)) {
                    if (statusResult.amount() == null || statusResult.amount().compareTo(unlock.getAmount()) >= 0) {
                        markUnlocked(unlock);
                    }
                } else if ("canceled".equals(st) || "cancelled".equals(st) || "failed".equals(st) || "expired".equals(st)) {
                    unlock.setStatus(ContactUnlockStatus.FAILED);
                    unlockRepository.save(unlock);
                }
            }
        }

        boolean isUnlocked = unlock.getStatus() == ContactUnlockStatus.UNLOCKED;
        return ContactUnlockStatusDto.builder()
                .sellerId(unlock.getSeller().getId())
                .sellerName(unlock.getSeller().getFullName())
                .unlocked(isUnlocked)
                .sellerPhone(isUnlocked ? unlock.getSeller().getPhone() : null)
                .feeAmount(unlock.getAmount())
                .currency("FCFA")
                .pendingReference(unlock.getStatus() == ContactUnlockStatus.INITIATED ? unlock.getTransactionReference() : null)
                .status(unlock.getStatus())
                .unlockedAt(unlock.getUnlockedAt())
                .build();
    }

    /**
     * Traite l'IPN PayTech lorsqu'il correspond à un déblocage de coordonnées vendeur (référence UNLOCK-...).
     * La signature SHA-256 et l'IP source sont vérifiées en amont par {@link PaymentService#handlePayTechIpn}.
     */
    @Transactional
    public void handlePayTechIpn(PayTechIpnPayload payload) {
        if (payload == null || payload.getRefCommand() == null || payload.getRefCommand().isBlank()) {
            return;
        }
        SellerContactUnlock unlock = unlockRepository.findByTransactionReferenceForUpdate(payload.getRefCommand().trim())
                .orElseThrow(() -> new IllegalArgumentException("Déblocage introuvable pour référence IPN."));

        if (unlock.getStatus() == ContactUnlockStatus.UNLOCKED) {
            log.info("IPN déblocage déjà traité (idempotent) pour ref={}.", unlock.getTransactionReference());
            return;
        }

        String event = payload.getTypeEvent() != null ? payload.getTypeEvent().trim().toLowerCase() : "";
        if ("sale_canceled".equals(event) || "sale_failed".equals(event) || "canceled".equals(event)) {
            unlock.setStatus(ContactUnlockStatus.FAILED);
            unlock.setGatewayResponsePayload("IPN:" + event);
            unlockRepository.save(unlock);
            return;
        }

        if (!"sale_complete".equals(event) && !"complete".equals(event)) {
            return;
        }

        if (payload.getCurrency() != null && !"XOF".equalsIgnoreCase(payload.getCurrency().trim())) {
            throw new IllegalStateException("Devise IPN incohérente : " + payload.getCurrency());
        }

        BigDecimal receivedAmount = payload.getFinalItemPrice() != null ? payload.getFinalItemPrice() : payload.getItemPrice();
        if (receivedAmount == null || receivedAmount.compareTo(unlock.getAmount()) < 0) {
            throw new IllegalStateException("Montant IPN insuffisant pour le déblocage du numéro vendeur.");
        }

        String tokenToCheck = payload.getToken() != null && !payload.getToken().isBlank()
                ? payload.getToken()
                : unlock.getPaytechToken();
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

        markUnlocked(unlock);
    }

    private void markUnlocked(SellerContactUnlock unlock) {
        if (unlock.getStatus() == ContactUnlockStatus.UNLOCKED) {
            return;
        }
        unlock.setStatus(ContactUnlockStatus.UNLOCKED);
        unlock.setUnlockedAt(LocalDateTime.now());
        unlockRepository.save(unlock);

        try {
            String link = unlock.getConversationId() != null
                    ? "/messages?conversation=" + unlock.getConversationId()
                    : (unlock.getProduct() != null ? "/product/" + unlock.getProduct().getId() : "/catalog");
            notificationService.createNotification(
                    unlock.getBuyer(),
                    "Numéro du vendeur débloqué",
                    "Le numéro de téléphone de " + unlock.getSeller().getFullName() + " est désormais visible.",
                    NotificationType.PAYMENT_CONFIRMED,
                    link
            );
        } catch (Exception ex) {
            log.warn("Erreur notification déblocage contact: {}", ex.getMessage());
        }
    }
}
