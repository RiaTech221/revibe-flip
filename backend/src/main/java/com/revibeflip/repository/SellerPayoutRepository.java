package com.revibeflip.repository;

import com.revibeflip.entity.SellerPayout;
import com.revibeflip.entity.enums.PayoutStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

@Repository
public interface SellerPayoutRepository extends JpaRepository<SellerPayout, Long> {

    Optional<SellerPayout> findByOrderId(Long orderId);

    boolean existsByOrderId(Long orderId);

    boolean existsByWaveTransferReference(String waveTransferReference);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT sp FROM SellerPayout sp WHERE sp.order.id = :orderId")
    Optional<SellerPayout> findByOrderIdForUpdate(@Param("orderId") Long orderId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT sp FROM SellerPayout sp WHERE sp.id = :id")
    Optional<SellerPayout> findByIdForUpdate(@Param("id") Long id);

    List<SellerPayout> findAllByOrderByCreatedAtDesc();

    Page<SellerPayout> findByStatusOrderByCreatedAtDesc(PayoutStatus status, Pageable pageable);

    List<SellerPayout> findByStatusOrderByCreatedAtDesc(PayoutStatus status);

    Page<SellerPayout> findAllByOrderByCreatedAtDesc(Pageable pageable);

    List<SellerPayout> findBySellerIdOrderByCreatedAtDesc(Long sellerId);

    long countByStatus(PayoutStatus status);

    @Query("SELECT COALESCE(SUM(sp.netAmount), 0) FROM SellerPayout sp WHERE sp.status IN ('PENDING', 'PROCESSING', 'MANUAL_REQUIRED')")
    BigDecimal sumPendingNetAmounts();

    @Query("SELECT COALESCE(SUM(COALESCE(sp.amountSent, sp.netAmount)), 0) FROM SellerPayout sp WHERE sp.status = 'COMPLETED'")
    BigDecimal sumCompletedAmounts();
}
