package com.revibeflip.repository;

import com.revibeflip.entity.SellerContactUnlock;
import com.revibeflip.entity.enums.ContactUnlockStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;

@Repository
public interface SellerContactUnlockRepository extends JpaRepository<SellerContactUnlock, Long> {

    boolean existsByBuyerIdAndSellerIdAndStatus(Long buyerId, Long sellerId, ContactUnlockStatus status);

    Optional<SellerContactUnlock> findFirstByBuyerIdAndSellerIdAndStatusOrderByCreatedAtDesc(
            Long buyerId, Long sellerId, ContactUnlockStatus status
    );

    Optional<SellerContactUnlock> findByTransactionReference(String transactionReference);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM SellerContactUnlock u WHERE u.transactionReference = :ref")
    Optional<SellerContactUnlock> findByTransactionReferenceForUpdate(@Param("ref") String transactionReference);

    @Query("SELECT u.seller.id FROM SellerContactUnlock u WHERE u.buyer.id = :buyerId AND u.status = :status")
    List<Long> findUnlockedSellerIdsByBuyerId(@Param("buyerId") Long buyerId, @Param("status") ContactUnlockStatus status);
}
