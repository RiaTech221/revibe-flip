package com.revibeflip.service;

import com.revibeflip.dto.DeliveryDto;
import com.revibeflip.dto.UpdateDeliveryStatusRequest;
import com.revibeflip.entity.Delivery;
import com.revibeflip.entity.Order;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.DeliveryStatus;
import com.revibeflip.entity.enums.NotificationType;
import com.revibeflip.entity.enums.OrderStatus;
import com.revibeflip.repository.DeliveryRepository;
import com.revibeflip.repository.OrderRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * Service métier de gestion logistique, suivi de livraison et assignation des transporteurs/coursiers.
 */
@Service
@RequiredArgsConstructor
public class DeliveryService {

    private final DeliveryRepository deliveryRepository;
    private final OrderRepository orderRepository;
    private final NotificationService notificationService;

    public DeliveryDto getDeliveryByOrderId(Long orderId, User currentUser) {
        Delivery delivery = deliveryRepository.findByOrderId(orderId)
                .orElseThrow(() -> new jakarta.persistence.EntityNotFoundException("Informations de livraison non trouvées pour la commande : " + orderId));
        validateDeliveryAccess(delivery, currentUser);
        return DeliveryDto.fromEntity(delivery);
    }

    public DeliveryDto getDeliveryByOrderId(Long orderId) {
        Delivery delivery = deliveryRepository.findByOrderId(orderId)
                .orElseThrow(() -> new jakarta.persistence.EntityNotFoundException("Informations de livraison non trouvées pour cette commande : " + orderId));
        return DeliveryDto.fromEntity(delivery);
    }

    public DeliveryDto getDeliveryByTrackingNumber(String trackingNumber, User currentUser) {
        Delivery delivery = deliveryRepository.findByTrackingNumber(trackingNumber)
                .orElseThrow(() -> new jakarta.persistence.EntityNotFoundException("Numéro de suivi introuvable : " + trackingNumber));
        validateDeliveryAccess(delivery, currentUser);
        return DeliveryDto.fromEntity(delivery);
    }

    public DeliveryDto getDeliveryByTrackingNumber(String trackingNumber) {
        Delivery delivery = deliveryRepository.findByTrackingNumber(trackingNumber)
                .orElseThrow(() -> new jakarta.persistence.EntityNotFoundException("Numéro de suivi introuvable : " + trackingNumber));
        return DeliveryDto.fromEntity(delivery);
    }

    public DeliveryDto getDeliveryById(Long deliveryId, User currentUser) {
        Delivery delivery = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new jakarta.persistence.EntityNotFoundException("Livraison non trouvée avec l'id : " + deliveryId));
        validateDeliveryAccess(delivery, currentUser);
        return DeliveryDto.fromEntity(delivery);
    }

    private void validateDeliveryAccess(Delivery delivery, User currentUser) {
        if (currentUser == null) {
            throw new org.springframework.security.access.AccessDeniedException("Authentification requise pour accéder aux informations de livraison.");
        }
        Order order = delivery.getOrder();
        if (order == null) {
            throw new org.springframework.security.access.AccessDeniedException("Commande introuvable pour cette livraison.");
        }

        boolean isBuyer = order.getBuyer() != null && order.getBuyer().getId().equals(currentUser.getId());
        boolean isSeller = order.getSeller() != null && order.getSeller().getId().equals(currentUser.getId());
        boolean isAdmin = currentUser.getRole() == com.revibeflip.entity.enums.Role.ROLE_ADMIN;

        if (!isBuyer && !isSeller && !isAdmin) {
            throw new org.springframework.security.access.AccessDeniedException("Accès refusé : cette livraison ne concerne aucune de vos commandes.");
        }
    }

    @Transactional
    public DeliveryDto updateDeliveryStatus(Long deliveryId, UpdateDeliveryStatusRequest request, User currentUser) {
        Delivery delivery = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new jakarta.persistence.EntityNotFoundException("Livraison non trouvée avec l'id : " + deliveryId));

        Order order = delivery.getOrder();
        if (order == null || currentUser == null) {
            throw new org.springframework.security.access.AccessDeniedException("Accès non autorisé.");
        }

        // SEC-04 : Seul le vendeur de la commande peut faire évoluer le statut de livraison
        boolean isSeller = order.getSeller() != null && order.getSeller().getId().equals(currentUser.getId());
        if (!isSeller) {
            throw new org.springframework.security.access.AccessDeniedException("Seul le vendeur de la commande peut mettre à jour le statut de livraison.");
        }

        // SEC-18 : Impossible de faire avancer la livraison d'une commande non payée, annulée ou expirée
        if (order.getStatus() == OrderStatus.PENDING_PAYMENT
                || order.getStatus() == OrderStatus.AWAITING_PAYMENT
                || order.getStatus() == OrderStatus.CANCELLED
                || order.getStatus() == OrderStatus.EXPIRED) {
            throw new IllegalStateException("Impossible de mettre à jour la livraison d'une commande au statut " + order.getStatus() + ".");
        }

        // SEC-04 : Validation de la machine à états logistique (ordre strict des 5 étapes ou remise directe en main propre)
        DeliveryStateMachine.validateTransition(delivery.getStatus(), request.getStatus(), order.getDeliveryMode());

        delivery.setStatus(request.getStatus());
        order.setDeliveryStatus(request.getStatus());
        if (request.getCarrierName() != null) delivery.setCarrierName(request.getCarrierName());
        if (request.getCarrierPhone() != null) delivery.setCarrierPhone(request.getCarrierPhone());
        if (request.getNotes() != null) delivery.setNotes(request.getNotes());

        if (DeliveryStatus.PICKED_UP.equals(request.getStatus()) && delivery.getPickedUpAt() == null) {
            delivery.setPickedUpAt(LocalDateTime.now());
            orderRepository.save(order);
        } else if (DeliveryStatus.DELIVERED.equals(request.getStatus())) {
            delivery.setDeliveredAt(LocalDateTime.now());
            OrderStateMachine.validateTransition(order.getStatus(), OrderStatus.DELIVERED);
            order.setStatus(OrderStatus.DELIVERED);
            orderRepository.save(order);
        } else if (DeliveryStatus.IN_TRANSIT.equals(request.getStatus())) {
            if (!OrderStatus.SHIPPED.equals(order.getStatus())) {
                OrderStateMachine.validateTransition(order.getStatus(), OrderStatus.SHIPPED);
                order.setStatus(OrderStatus.SHIPPED);
            }
            orderRepository.save(order);
        } else {
            orderRepository.save(order);
        }

        Delivery saved = deliveryRepository.save(delivery);

        Map<String, String> deliveryVars = Map.of(
                "orderNumber", order.getOrderNumber(),
                "statusLabel", request.getStatus().getLabel()
        );

        // Notify Buyer
        String buyerTitle = DeliveryStatus.DELIVERED.equals(request.getStatus())
                ? "Produit livré — Confirmation requise"
                : "Suivi colis : {statusLabel}";
        String buyerTemplate = DeliveryStatus.DELIVERED.equals(request.getStatus())
                ? "Votre commande {orderNumber} a été livrée. Veuillez confirmer la réception si tout est conforme ou ouvrir un litige en cas de problème."
                : "Votre commande {orderNumber} a changé de statut : {statusLabel}";

        notificationService.createTemplatedNotification(
                order.getBuyer(),
                "notif.delivery.status_buyer",
                deliveryVars,
                buyerTitle,
                buyerTemplate,
                NotificationType.DELIVERY_STATUS_CHANGED,
                "/orders/" + order.getId()
        );

        // Notify Seller
        notificationService.createTemplatedNotification(
                order.getSeller(),
                "notif.delivery.status_seller",
                deliveryVars,
                "Mise à jour livraison : {statusLabel}",
                "La commande {orderNumber} est désormais : {statusLabel}",
                NotificationType.DELIVERY_STATUS_CHANGED,
                "/orders/" + order.getId()
        );

        return DeliveryDto.fromEntity(saved);
    }
}
