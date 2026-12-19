package com.revibeflip.service;

import com.revibeflip.entity.Order;
import com.revibeflip.entity.OrderItem;
import com.revibeflip.entity.Payment;
import com.revibeflip.entity.Product;
import com.revibeflip.entity.enums.OrderStatus;
import com.revibeflip.entity.enums.PaymentStatus;
import com.revibeflip.entity.enums.ProductStatus;
import com.revibeflip.repository.OrderRepository;
import com.revibeflip.repository.PaymentRepository;
import com.revibeflip.repository.ProductRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

/**
 * Expire automatiquement les commandes restées en PENDING_PAYMENT sans déclaration de paiement
 * après dépassement de leur fenêtre de réservation.
 *
 * <p>Ne touche jamais une commande dont le paiement est en cours de vérification Finance
 * (PENDING_VERIFICATION, FUNDS_VERIFIED, INFO_REQUESTED) ou déjà confirmé (SUCCESS).</p>
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class PendingOrderExpirationScheduler {

    private static final Set<PaymentStatus> PROTECTED_PAYMENT_STATUSES = Set.of(
            PaymentStatus.PENDING_VERIFICATION,
            PaymentStatus.FUNDS_VERIFIED,
            PaymentStatus.INFO_REQUESTED,
            PaymentStatus.SUCCESS
    );

    private static final List<OrderStatus> ACTIVE_PRODUCT_ORDER_STATUSES = List.of(
            OrderStatus.PAID_ESCROW_LOCKED,
            OrderStatus.SHIPPED,
            OrderStatus.DELIVERED,
            OrderStatus.COMPLETED
    );

    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final ProductRepository productRepository;

    @Scheduled(fixedDelay = 900_000)
    @Transactional
    public int expireAbandonedPendingOrders() {
        LocalDateTime now = LocalDateTime.now();
        List<Order> expiredCandidates = orderRepository.findByStatusAndReservationExpiresAtBefore(
                OrderStatus.PENDING_PAYMENT, now
        );
        if (expiredCandidates == null || expiredCandidates.isEmpty()) {
            return 0;
        }

        int expiredCount = 0;
        for (Order order : expiredCandidates) {
            Payment payment = paymentRepository.findByOrderId(order.getId()).orElse(null);
            if (payment != null && PROTECTED_PAYMENT_STATUSES.contains(payment.getStatus())) {
                continue;
            }

            if (!OrderStateMachine.canTransition(order.getStatus(), OrderStatus.EXPIRED)) {
                continue;
            }

            order.setStatus(OrderStatus.EXPIRED);
            orderRepository.save(order);

            if (payment != null && payment.getStatus() == PaymentStatus.INITIATED) {
                payment.setStatus(PaymentStatus.FAILED);
                paymentRepository.save(payment);
            }

            releaseProductIfReservedAndUnused(order, order.getProduct());
            if (order.getItems() != null) {
                for (OrderItem item : order.getItems()) {
                    releaseProductIfReservedAndUnused(order, item.getProduct());
                }
            }

            expiredCount++;
        }

        if (expiredCount > 0) {
            log.info("Expiration automatique : {} commande(s) PENDING_PAYMENT abandonnée(s) clôturée(s).", expiredCount);
        }
        return expiredCount;
    }

    private void releaseProductIfReservedAndUnused(Order order, Product product) {
        if (product == null || product.getStatus() != ProductStatus.RESERVED) {
            return;
        }
        boolean heldElsewhere = orderRepository.existsOtherActiveOrderForProduct(
                product.getId(), order.getId(), ACTIVE_PRODUCT_ORDER_STATUSES
        );
        if (!heldElsewhere) {
            product.setStatus(ProductStatus.ACTIVE);
            productRepository.save(product);
        }
    }
}
