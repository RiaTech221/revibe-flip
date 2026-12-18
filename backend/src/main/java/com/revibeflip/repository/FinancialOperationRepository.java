package com.revibeflip.repository;

import com.revibeflip.entity.FinancialOperation;
import com.revibeflip.entity.enums.FinancialOperationType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FinancialOperationRepository extends JpaRepository<FinancialOperation, Long> {

    boolean existsByOperationReference(String operationReference);

    List<FinancialOperation> findByOrderIdOrderByCreatedAtDesc(Long orderId);

    @Query("""
            SELECT fo FROM FinancialOperation fo
            WHERE (:type IS NULL OR fo.operationType = :type)
              AND (:orderNumber IS NULL OR LOWER(fo.orderNumber) LIKE LOWER(CONCAT('%', :orderNumber, '%'))
                   OR LOWER(fo.operationReference) LIKE LOWER(CONCAT('%', :orderNumber, '%'))
                   OR LOWER(fo.waveReference) LIKE LOWER(CONCAT('%', :orderNumber, '%')))
            ORDER BY fo.createdAt DESC, fo.id DESC
            """)
    Page<FinancialOperation> searchOperations(
            @Param("type") FinancialOperationType type,
            @Param("orderNumber") String orderNumber,
            Pageable pageable
    );
}
