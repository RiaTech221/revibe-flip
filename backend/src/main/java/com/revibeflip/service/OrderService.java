package com.revibeflip.service;

import com.revibeflip.dto.CreateOrderRequest;
import com.revibeflip.dto.DeliveryDto;
import com.revibeflip.dto.OrderDto;
import com.revibeflip.dto.PaymentDto;
import com.revibeflip.dto.UserDto;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.*;
import com.revibeflip.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.stream.Collectors;

/**
 * Service Métier : Gestion du cycle de vie des Commandes et du Séquestre (Escrow).
 *
 * <p>Responsabilités principales selon les principes de Clean Architecture :</p>
 * <ul>
 *   <li>Validation stricte des règles métier (compte non suspendu, article actif, anti-doublon d'achat).</li>
 *   <li>Calcul dynamique des frais de protection sous séquestre (1%) et commissions plateforme.</li>
 *   <li>Transition d'état sécurisée (PENDING_PAYMENT -> PAID_ESCROW_LOCKED -> SHIPPED -> DELIVERED -> COMPLETED).</li>
 *   <li>Libération conditionnelle des fonds séquestrés vers le vendeur après confirmation acheteur.</li>
 * </ul>
 *
 * @author Équipe Ingénierie ReVibe FliP
 * @version 1.0
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class OrderService {

    private final OrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final DeliveryRepository deliveryRepository;
    private final PaymentRepository paymentRepository;
    private final NotificationService notificationService;
    private final PlatformSettingRepository platformSettingRepository;
    private final CartRepository cartRepository;
    private final PaymentService paymentService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.revibeflip.repository.DisputeRepository disputeRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private FeatureGuard featureGuard;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ContactUnlockService contactUnlockService;

    private final Random random = new Random();

    /**
     * Crée une nouvelle commande avec verrouillage des fonds sous séquestre.
     *
     * @param request Données de la commande (article, mode de livraison, coordonnées destinataire).
     * @param buyer   Utilisateur acheteur authentifié.
     * @return OrderDto DTO enrichi représentant la commande créée.
     * @throws IllegalStateException Si l'acheteur est suspendu ou si l'article est indisponible.
     * @throws IllegalArgumentException Si l'acheteur tente d'acheter son propre article.
     */
    @Transactional
    public OrderDto createOrder(CreateOrderRequest request, User buyer) {
        if (featureGuard != null) featureGuard.assertEnabled(com.revibeflip.entity.enums.PlatformFeature.PAYMENT);
        if (Boolean.TRUE.equals(buyer.getIsSuspended())) {
            throw new IllegalStateException("Votre compte est actuellement suspendu. Vous ne pouvez pas passer de commande.");
        }

        Product product = productRepository.findById(request.getProductId())
                .orElseThrow(() -> new IllegalArgumentException("Article non trouvé."));

        if (!ProductStatus.ACTIVE.equals(product.getStatus())) {
            throw new IllegalStateException("Cet article n'est plus disponible à l'achat.");
        }

        if (orderRepository.existsByProductIdAndStatusIn(product.getId(), List.of(
                OrderStatus.PAID_ESCROW_LOCKED,
                OrderStatus.SHIPPED,
                OrderStatus.DELIVERED,
                OrderStatus.COMPLETED
        ))) {
            throw new IllegalStateException("Cet article fait déjà l'objet d'une commande en cours ou est déjà vendu.");
        }

        if (product.getSeller().getId().equals(buyer.getId())) {
            throw new IllegalArgumentException("Vous ne pouvez pas acheter votre propre article.");
        }

        // L'article reste ACTIVE tant que l'acheteur n'a pas soumis sa preuve de paiement Wave
        // (la réservation atomique RESERVED est appliquée au moment de submitManualWaveProof).

        int reservationHours = platformSettingRepository.findFirstByOrderByIdAsc()
                .map(PlatformSetting::getReservationDurationHours)
                .orElse(24);
        LocalDateTime now = LocalDateTime.now();
        // Fenêtre courte (2h max) tant que le paiement n'a pas été déclaré ; prolongée à 24h dès la déclaration Wave
        int draftHours = Math.min(2, Math.max(1, reservationHours));
        LocalDateTime reservationExpiresAt = now.plusHours(draftHours);

        // Point 4 : Taux configurables lus depuis la base de données (PlatformSetting)
        BigDecimal rawCommissionPct = platformSettingRepository.findFirstByOrderByIdAsc()
                .map(PlatformSetting::getCommissionRate)
                .orElse(BigDecimal.valueOf(20.0));
        BigDecimal currentCommissionRate = rawCommissionPct
                .divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);

        BigDecimal rawValidationFeePct = platformSettingRepository.findFirstByOrderByIdAsc()
                .map(PlatformSetting::getValidationFeeRate)
                .orElse(BigDecimal.valueOf(1.0));
        BigDecimal currentValidationFeeRate = rawValidationFeePct
                .divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);

        BigDecimal itemPrice = product.getPrice();
        // Frais de validation (1%)
        BigDecimal validationFee = itemPrice.multiply(currentValidationFeeRate).setScale(0, RoundingMode.HALF_UP);
        // Delivery fee: 2000 FCFA for home delivery, 0 for in-person handover
        BigDecimal deliveryFee = DeliveryMode.HOME_DELIVERY.equals(request.getDeliveryMode())
                ? BigDecimal.valueOf(2000)
                : BigDecimal.ZERO;

        BigDecimal totalAmount = itemPrice.add(validationFee).add(deliveryFee);

        // Platform commission on the product sale
        BigDecimal platformCommission = itemPrice.multiply(currentCommissionRate).setScale(0, RoundingMode.HALF_UP);
        BigDecimal sellerPayout = itemPrice.subtract(platformCommission);

        // Anti-doublon : réutiliser une commande PENDING_PAYMENT déjà ouverte par ce même acheteur sur ce même article
        List<Order> existingPendingOrders = orderRepository.findByBuyerIdAndProductIdAndStatusOrderByCreatedAtDesc(
                buyer.getId(), product.getId(), OrderStatus.PENDING_PAYMENT
        );
        if (existingPendingOrders != null && !existingPendingOrders.isEmpty()) {
            for (Order existing : existingPendingOrders) {
                if (existing.getChatOfferId() != null) {
                    continue;
                }
                if (existing.getItems() != null && existing.getItems().size() > 1) {
                    continue;
                }
                Payment existingPayment = paymentRepository.findByOrderId(existing.getId()).orElse(null);
                boolean proofAlreadySubmitted = existingPayment != null && (
                        existingPayment.getStatus() == PaymentStatus.PENDING_VERIFICATION
                                || existingPayment.getStatus() == PaymentStatus.FUNDS_VERIFIED
                                || existingPayment.getStatus() == PaymentStatus.INFO_REQUESTED
                                || existingPayment.getStatus() == PaymentStatus.SUCCESS
                );
                if (proofAlreadySubmitted) {
                    return enrichOrderDtoForViewer(existing, buyer);
                }

                boolean isExpired = existing.getReservationExpiresAt() != null
                        && now.isAfter(existing.getReservationExpiresAt());
                if (isExpired) {
                    existing.setStatus(OrderStatus.EXPIRED);
                    orderRepository.save(existing);
                    if (existingPayment != null && existingPayment.getStatus() == PaymentStatus.INITIATED) {
                        existingPayment.setStatus(PaymentStatus.FAILED);
                        paymentRepository.save(existingPayment);
                    }
                    continue;
                }

                // Réutilisation propre : mettre à jour livraison et montants sans créer de doublon
                existing.setOriginalPrice(itemPrice);
                existing.setAgreedPrice(itemPrice);
                existing.setItemPrice(itemPrice);
                existing.setValidationFee(validationFee);
                existing.setDeliveryFee(deliveryFee);
                existing.setTotalAmount(totalAmount);
                existing.setPlatformCommission(platformCommission);
                existing.setCommissionRateApplied(rawCommissionPct);
                existing.setValidationFeeRateApplied(rawValidationFeePct);
                existing.setSellerPayout(sellerPayout);
                existing.setDeliveryMode(request.getDeliveryMode());
                existing.setDeliveryAddress(request.getDeliveryAddress());
                existing.setDeliveryCity(request.getDeliveryCity() != null ? request.getDeliveryCity() : "Dakar");
                existing.setDeliveryPhone(request.getDeliveryPhone() != null ? request.getDeliveryPhone() : buyer.getPhone());
                existing.setDeliveryNotes(request.getDeliveryNotes());
                existing.setReservationExpiresAt(reservationExpiresAt);
                Order reusedOrder = orderRepository.save(existing);

                deliveryRepository.findByOrderId(reusedOrder.getId()).ifPresent(d -> {
                    d.setMode(request.getDeliveryMode());
                    d.setCarrierName(DeliveryMode.HOME_DELIVERY.equals(request.getDeliveryMode())
                            ? "Express Moto Dakar"
                            : "Remise en main propre");
                    deliveryRepository.save(d);
                });

                if (existingPayment != null && (existingPayment.getStatus() == PaymentStatus.INITIATED
                        || existingPayment.getStatus() == PaymentStatus.FAILED
                        || existingPayment.getStatus() == PaymentStatus.REJECTED)) {
                    existingPayment.setAmount(totalAmount);
                    existingPayment.setValidationFee(validationFee);
                    paymentRepository.save(existingPayment);
                }

                cleanupProductFromBuyerCart(buyer.getId(), product.getId());
                log.info("Commande PENDING_PAYMENT réutilisée sans doublon : {} (acheteur={}, produit={})",
                        reusedOrder.getOrderNumber(), buyer.getId(), product.getId());
                return enrichOrderDtoForViewer(reusedOrder, buyer);
            }
        }

        String orderNumber = "RF-" + java.time.LocalDate.now().getYear() + "-" + String.format("%05d", 10000 + random.nextInt(90000));

        Order order = Order.builder()
                .orderNumber(orderNumber)
                .buyer(buyer)
                .seller(product.getSeller())
                .product(product)
                .originalPrice(itemPrice)
                .agreedPrice(itemPrice)
                .itemPrice(itemPrice)
                .validationFee(validationFee)
                .deliveryFee(deliveryFee)
                .totalAmount(totalAmount)
                .platformCommission(platformCommission)
                .commissionRateApplied(rawCommissionPct)
                .validationFeeRateApplied(rawValidationFeePct)
                .sellerPayout(sellerPayout)
                .deliveryMode(request.getDeliveryMode())
                .deliveryAddress(request.getDeliveryAddress())
                .deliveryCity(request.getDeliveryCity() != null ? request.getDeliveryCity() : "Dakar")
                .deliveryPhone(request.getDeliveryPhone() != null ? request.getDeliveryPhone() : buyer.getPhone())
                .deliveryNotes(request.getDeliveryNotes())
                .status(OrderStatus.PENDING_PAYMENT)
                .reservationExpiresAt(reservationExpiresAt)
                .build();

        Order savedOrder = orderRepository.save(order);

        // Create Delivery entry
        String trackingNumber = "TRK-DKR-" + String.format("%05d", 10000 + random.nextInt(90000));
        Delivery delivery = Delivery.builder()
                .order(savedOrder)
                .trackingNumber(trackingNumber)
                .mode(request.getDeliveryMode())
                .status(DeliveryStatus.PENDING)
                .estimatedDelivery(LocalDateTime.now().plusDays(1))
                .carrierName(DeliveryMode.HOME_DELIVERY.equals(request.getDeliveryMode()) ? "Express Moto Dakar" : "Remise en main propre")
                .build();
        deliveryRepository.save(delivery);

        // Nettoyage automatique de l'article dans le panier de l'acheteur s'il y était
        cleanupProductFromBuyerCart(buyer.getId(), product.getId());

        // Notify seller of new pending order
        notificationService.createTemplatedNotification(
                product.getSeller(),
                "notif.order.created",
                Map.of(
                        "buyerName", buyer.getFullName(),
                        "productTitle", product.getTitle(),
                        "orderNumber", savedOrder.getOrderNumber()
                ),
                "Nouvelle intention d'achat !",
                "{buyerName} a initié une commande pour votre article : {productTitle}",
                NotificationType.ORDER_CREATED,
                "/orders/" + savedOrder.getId()
        );

        return enrichOrderDtoForViewer(savedOrder, buyer);
    }

    private void cleanupProductFromBuyerCart(Long buyerId, Long productId) {
        try {
            cartRepository.findByBuyerId(buyerId).ifPresent(cart -> {
                boolean removed = cart.getItems().removeIf(item -> item.getProduct().getId().equals(productId));
                if (removed) {
                    if (cart.getItems().isEmpty()) {
                        cart.setSeller(null);
                    }
                    cartRepository.save(cart);
                }
            });
        } catch (Exception e) {
            log.warn("Impossible de nettoyer le panier de l'acheteur {} : {}", buyerId, e.getMessage());
        }
    }

    /**
     * Récupère une commande par son identifiant avec contrôle d'accès strict (RBAC).
     *
     * @param id          Identifiant unique de la commande.
     * @param currentUser Utilisateur tentant d'accéder à la commande.
     * @return OrderDto Détails complets de la commande avec livraison et paiement.
     * @throws org.springframework.security.access.AccessDeniedException Si l'utilisateur n'est ni l'acheteur, ni le vendeur, ni un administrateur.
     */
    public OrderDto getOrderById(Long id, User currentUser) {
        Order order = orderRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Commande non trouvée."));

        boolean isBuyer = order.getBuyer().getId().equals(currentUser.getId());
        boolean isSeller = order.getSeller().getId().equals(currentUser.getId());
        boolean isAdmin = "ROLE_ADMIN".equals(currentUser.getRole().name());

        if (!isBuyer && !isSeller && !isAdmin) {
            throw new org.springframework.security.access.AccessDeniedException("Accès non autorisé à cette commande.");
        }

        return enrichOrderDtoForViewer(order, currentUser);
    }

    public List<OrderDto> getUserOrdersAsBuyer(Long buyerId) {
        return orderRepository.findByBuyerIdOrderByCreatedAtDesc(buyerId)
                .stream()
                .map(o -> enrichOrderDtoForBuyerId(o, buyerId))
                .collect(Collectors.toList());
    }

    public org.springframework.data.domain.Page<OrderDto> getBuyerOrdersPaginated(Long buyerId, OrderStatus status, org.springframework.data.domain.Pageable pageable) {
        return orderRepository.searchBuyerOrdersPage(buyerId, status, pageable)
                .map(o -> enrichOrderDtoForBuyerId(o, buyerId));
    }

    public List<OrderDto> getUserOrdersAsSeller(Long sellerId) {
        return orderRepository.findBySellerIdOrderByCreatedAtDesc(sellerId)
                .stream()
                .map(this::enrichOrderDto)
                .collect(Collectors.toList());
    }

    /**
     * Confirme la réception conforme de l'article par l'acheteur et débloque le séquestre.
     *
     * <p>Conséquences métier :</p>
     * <ul>
     *   <li>Statut commande -> COMPLETED.</li>
     *   <li>Statut livraison -> DELIVERED.</li>
     *   <li>Statut séquestre paiement -> RELEASED_TO_SELLER (versement des gains au vendeur).</li>
     *   <li>Notifications push/in-app envoyées au vendeur et invitation d'avis envoyée à l'acheteur.</li>
     * </ul>
     *
     * @param orderId Identifiant de la commande à valider.
     * @param buyer   Acheteur confirmant la commande.
     * @return OrderDto Commande mise à jour.
     */
    /**
     * Confirme la réception de l'article par l'acheteur et débloque le séquestre vendeur (SEC-03).
     *
     * <p>Règles de sécurité :</p>
     * <ul>
     *   <li>Seul l'acheteur authentifié de la commande peut confirmer la réception (exclusion de tout rôle tiers ou admin).</li>
     *   <li>Ce point d'entrée n'est pas @Transactional afin de garantir le protocole de libération en 3 temps sans verrou réseau.</li>
     * </ul>
     *
     * @param orderId Identifiant de la commande à valider.
     * @param buyer   Acheteur confirmant la commande.
     * @return OrderDto Commande mise à jour.
     */
    public OrderDto confirmReceipt(Long orderId, User buyer) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Commande non trouvée."));

        // SEC-03 : Seul l'acheteur propriétaire de la commande peut confirmer la réception
        if (buyer == null || order.getBuyer() == null || !order.getBuyer().getId().equals(buyer.getId())) {
            throw new org.springframework.security.access.AccessDeniedException("Seul l'acheteur peut confirmer la réception.");
        }

        if (order.getStatus() == OrderStatus.DISPUTED || (disputeRepository != null && disputeRepository.existsByOrderIdAndStatusIn(orderId,
                java.util.Set.of(
                        com.revibeflip.entity.enums.DisputeStatus.OPEN,
                        com.revibeflip.entity.enums.DisputeStatus.UNDER_REVIEW,
                        com.revibeflip.entity.enums.DisputeStatus.INFO_REQUESTED)))) {
            throw new IllegalStateException("Impossible de confirmer la réception : un litige est en cours sur cette commande.");
        }

        boolean isDirectHandoverPaid = DeliveryMode.DIRECT_HANDOVER.equals(order.getDeliveryMode())
                && order.getStatus() == OrderStatus.PAID_ESCROW_LOCKED;

        if (order.getStatus() != OrderStatus.DELIVERED && !isDirectHandoverPaid) {
            throw new IllegalStateException("La confirmation de réception n'est possible qu'une fois la commande livrée (statut actuel : " + order.getStatus() + ").");
        }

        if (isDirectHandoverPaid) {
            OrderStateMachine.validateTransition(order.getStatus(), OrderStatus.DELIVERED);
            order.setStatus(OrderStatus.DELIVERED);
            order.setDeliveryStatus(DeliveryStatus.DELIVERED);
            orderRepository.save(order);
            deliveryRepository.findByOrderId(orderId).ifPresent(d -> {
                d.setStatus(DeliveryStatus.DELIVERED);
                deliveryRepository.save(d);
            });
        }

        // Point d'intégration : Rattachement de Report à Order à modéliser (actuellement Report cible Product/User sans lien direct Order).

        // SEC-03 : Déclenchement du protocole de libération sécurisé en 3 temps (unique et protégé contre la concurrence)
        paymentService.releaseFundsToSeller(orderId);

        Order updatedOrder = orderRepository.findByIdWithDetails(orderId)
                .orElseGet(() -> orderRepository.findById(orderId)
                        .orElseThrow(() -> new IllegalArgumentException("Commande non trouvée après libération.")));
        return enrichOrderDtoForViewer(updatedOrder, buyer);
    }

    private OrderDto enrichOrderDtoForViewer(Order order, User viewer) {
        OrderDto dto = enrichOrderDto(order);
        if (viewer == null) return dto;
        boolean isAdmin = "ROLE_ADMIN".equals(viewer.getRole().name());
        boolean isSeller = order.getSeller() != null && order.getSeller().getId().equals(viewer.getId());
        if (!isAdmin && !isSeller && order.getSeller() != null) {
            boolean unlocked = contactUnlockService != null
                    && contactUnlockService.isSellerPhoneUnlockedForBuyer(viewer.getId(), order.getSeller().getId());
            dto.setSeller(UserDto.sanitizedForParticipant(order.getSeller(), unlocked));
        }
        return dto;
    }

    private OrderDto enrichOrderDtoForBuyerId(Order order, Long buyerId) {
        OrderDto dto = enrichOrderDto(order);
        if (order.getSeller() != null) {
            boolean unlocked = contactUnlockService != null
                    && contactUnlockService.isSellerPhoneUnlockedForBuyer(buyerId, order.getSeller().getId());
            dto.setSeller(UserDto.sanitizedForParticipant(order.getSeller(), unlocked));
        }
        return dto;
    }

    public OrderDto enrichOrderDto(Order order) {
        OrderDto dto = OrderDto.fromEntity(order);
        deliveryRepository.findByOrderId(order.getId()).ifPresent(d -> dto.setDelivery(DeliveryDto.fromEntity(d)));
        paymentRepository.findByOrderId(order.getId()).ifPresent(p -> dto.setPayment(PaymentDto.fromEntity(p)));
        return dto;
    }
}
