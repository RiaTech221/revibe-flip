package com.revibeflip.repository;

import com.revibeflip.entity.WaveReconciliationBatch;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface WaveReconciliationBatchRepository extends JpaRepository<WaveReconciliationBatch, Long> {
    List<WaveReconciliationBatch> findTop20ByOrderByCreatedAtDesc();
}
