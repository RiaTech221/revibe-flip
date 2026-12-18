package com.revibeflip.repository;

import com.revibeflip.entity.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

/**
 * Interface Spring Data JPA pour les transactions de paiement mobile et le séquestre.
 */
@Repository
public interface PaymentRepository extends JpaRepository<Payment, Long> {
    Optional<Payment> findByOrderId(Long orderId);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.QueryHints({@jakarta.persistence.QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000")})
    @org.springframework.data.jpa.repository.Query("SELECT p FROM Payment p WHERE p.order.id = :orderId")
    Optional<Payment> findByOrderIdForUpdate(@org.springframework.data.repository.query.Param("orderId") Long orderId);
    Optional<Payment> findByTransactionReference(String transactionReference);
    Optional<Payment> findByPaytechToken(String paytechToken);
    Optional<Payment> findByPayoutReference(String payoutReference);
    java.util.List<Payment> findByStatusAndCreatedAtBefore(
            com.revibeflip.entity.enums.PaymentStatus status,
            java.time.LocalDateTime before
    );
    java.util.List<Payment> findAllByOrderByCreatedAtDesc();

    long countByStatus(com.revibeflip.entity.enums.PaymentStatus status);

    long countByStatusAndCreatedAtBetween(
            com.revibeflip.entity.enums.PaymentStatus status,
            java.time.LocalDateTime start,
            java.time.LocalDateTime end
    );

    java.util.List<Payment> findByCreatedAtBetween(java.time.LocalDateTime start, java.time.LocalDateTime end);

    java.util.List<Payment> findByEscrowStatus(com.revibeflip.entity.enums.EscrowStatus escrowStatus);

    @org.springframework.data.jpa.repository.Query(
            "SELECT p FROM Payment p JOIN FETCH p.order o " +
            "WHERE p.status = com.revibeflip.entity.enums.PaymentStatus.SUCCESS " +
            "AND p.escrowStatus = com.revibeflip.entity.enums.EscrowStatus.LOCKED " +
            "AND o.status IN (com.revibeflip.entity.enums.OrderStatus.DELIVERED, com.revibeflip.entity.enums.OrderStatus.COMPLETED) " +
            "AND p.payoutStatus IN (com.revibeflip.entity.enums.PayoutStatus.FAILED, com.revibeflip.entity.enums.PayoutStatus.MANUAL_REQUIRED, com.revibeflip.entity.enums.PayoutStatus.PROCESSING, com.revibeflip.entity.enums.PayoutStatus.NONE) " +
            "ORDER BY p.createdAt DESC"
    )
    java.util.List<Payment> findBlockedEscrowPayouts();

    @org.springframework.data.jpa.repository.Query("SELECT p FROM Payment p WHERE " +
           "(:query IS NULL OR :query = '' OR LOWER(p.transactionReference) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(p.order.orderNumber) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(p.order.buyer.firstName) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(p.order.buyer.lastName) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(p.order.seller.firstName) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(p.order.seller.lastName) LIKE LOWER(CONCAT('%', :query, '%'))) AND " +
           "(:method IS NULL OR p.paymentMethod = :method)")
    org.springframework.data.domain.Page<Payment> searchPaymentsPage(
            @org.springframework.data.repository.query.Param("query") String query,
            @org.springframework.data.repository.query.Param("method") com.revibeflip.entity.enums.PaymentMethod method,
            org.springframework.data.domain.Pageable pageable
    );

    @org.springframework.data.jpa.repository.Query("SELECT p FROM Payment p WHERE p.order.seller.id = :sellerId ORDER BY p.createdAt DESC")
    org.springframework.data.domain.Page<Payment> findBySellerId(
            @org.springframework.data.repository.query.Param("sellerId") Long sellerId,
            org.springframework.data.domain.Pageable pageable
    );

    java.util.List<Payment> findByStatusOrderByCreatedAtDesc(com.revibeflip.entity.enums.PaymentStatus status);

    java.util.List<Payment> findByStatusInOrderByCreatedAtDesc(java.util.Collection<com.revibeflip.entity.enums.PaymentStatus> statuses);

    org.springframework.data.domain.Page<Payment> findByStatusInOrderByCreatedAtDesc(
            java.util.Collection<com.revibeflip.entity.enums.PaymentStatus> statuses,
            org.springframework.data.domain.Pageable pageable
    );

    java.util.Optional<Payment> findByWaveTransactionReferenceIgnoreCase(String waveTransactionReference);

    @org.springframework.data.jpa.repository.Query("SELECT COALESCE(SUM(p.amount), 0) FROM Payment p WHERE p.status = :status")
    java.math.BigDecimal sumAmountByStatus(@org.springframework.data.repository.query.Param("status") com.revibeflip.entity.enums.PaymentStatus status);
}
