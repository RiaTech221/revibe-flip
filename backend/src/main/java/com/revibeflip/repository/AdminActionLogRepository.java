package com.revibeflip.repository;

import com.revibeflip.entity.AdminActionLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

/**
 * Interface Spring Data JPA pour la journalisation et l'audit des actions administratives et de maintenance.
 */
@Repository
public interface AdminActionLogRepository extends JpaRepository<AdminActionLog, Long> {
    List<AdminActionLog> findTop20ByOrderByCreatedAtDesc();
    Page<AdminActionLog> findAllByOrderByCreatedAtDesc(Pageable pageable);

    @Query("""
        SELECT l FROM AdminActionLog l LEFT JOIN l.admin a
        WHERE (:space IS NULL
               OR (:space = 'MAINTAINER' AND (SUBSTRING(l.actionType, 1, 12) = 'MAINTENANCE_' OR l.actionType = 'PLATFORM_STATUS_UPDATE'))
               OR (:space = 'ADMIN' AND NOT (SUBSTRING(l.actionType, 1, 12) = 'MAINTENANCE_' OR l.actionType = 'PLATFORM_STATUS_UPDATE')))
          AND (:query IS NULL
               OR LOWER(COALESCE(l.actionType, '')) LIKE LOWER(CONCAT('%', :query, '%'))
               OR LOWER(COALESCE(l.targetType, '')) LIKE LOWER(CONCAT('%', :query, '%'))
               OR LOWER(COALESCE(l.targetId, '')) LIKE LOWER(CONCAT('%', :query, '%'))
               OR LOWER(COALESCE(l.details, '')) LIKE LOWER(CONCAT('%', :query, '%'))
               OR LOWER(COALESCE(a.firstName, '')) LIKE LOWER(CONCAT('%', :query, '%'))
               OR LOWER(COALESCE(a.lastName, '')) LIKE LOWER(CONCAT('%', :query, '%'))
               OR LOWER(COALESCE(a.phone, '')) LIKE LOWER(CONCAT('%', :query, '%')))
    """)
    Page<AdminActionLog> searchAuditLogs(
            @Param("space") String space,
            @Param("query") String query,
            Pageable pageable
    );
}
