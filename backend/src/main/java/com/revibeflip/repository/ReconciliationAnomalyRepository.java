package com.revibeflip.repository;

import com.revibeflip.entity.ReconciliationAnomaly;
import com.revibeflip.entity.enums.AnomalyStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ReconciliationAnomalyRepository extends JpaRepository<ReconciliationAnomaly, Long> {
    List<ReconciliationAnomaly> findByBatchIdOrderByCreatedAtDesc(Long batchId);
    List<ReconciliationAnomaly> findAllByOrderByCreatedAtDesc();
    List<ReconciliationAnomaly> findByStatusOrderByCreatedAtDesc(AnomalyStatus status);
    long countByStatus(AnomalyStatus status);
}
