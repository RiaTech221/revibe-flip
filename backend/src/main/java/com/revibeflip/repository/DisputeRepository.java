package com.revibeflip.repository;

import com.revibeflip.entity.Dispute;
import com.revibeflip.entity.enums.DisputeStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface DisputeRepository extends JpaRepository<Dispute, Long> {

    List<Dispute> findByOrderIdOrderByCreatedAtDesc(Long orderId);

    boolean existsByOrderIdAndStatusIn(Long orderId, Collection<DisputeStatus> statuses);

    Optional<Dispute> findFirstByOrderIdAndStatusIn(Long orderId, Collection<DisputeStatus> statuses);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM Dispute d WHERE d.id = :id")
    Optional<Dispute> findByIdForUpdate(@Param("id") Long id);

    Page<Dispute> findByStatusOrderByCreatedAtDesc(DisputeStatus status, Pageable pageable);

    Page<Dispute> findAllByOrderByCreatedAtDesc(Pageable pageable);

    List<Dispute> findByOpenedByIdOrderByCreatedAtDesc(Long buyerId);

    long countByStatusIn(Collection<DisputeStatus> statuses);

    @Query("SELECT COALESCE(SUM(d.disputedAmount), 0) FROM Dispute d WHERE d.status IN :statuses")
    BigDecimal sumDisputedAmountByStatusIn(@Param("statuses") Collection<DisputeStatus> statuses);
}
