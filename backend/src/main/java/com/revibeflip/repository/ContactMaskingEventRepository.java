package com.revibeflip.repository;

import com.revibeflip.entity.ContactMaskingEvent;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface ContactMaskingEventRepository extends JpaRepository<ContactMaskingEvent, Long> {

    List<ContactMaskingEvent> findTop100ByOrderByCreatedAtDesc();

    Page<ContactMaskingEvent> findByOrderByCreatedAtDesc(Pageable pageable);

    long countByCreatedAtAfter(LocalDateTime since);

    @Query("SELECT COUNT(DISTINCT e.sender.id) FROM ContactMaskingEvent e")
    long countDistinctSenders();

    @Query("""
            SELECT e FROM ContactMaskingEvent e
            WHERE (:type IS NULL OR :type = '' OR e.detectionType = :type)
              AND (:query IS NULL OR :query = ''
                   OR LOWER(e.sender.firstName) LIKE LOWER(CONCAT('%', :query, '%'))
                   OR LOWER(e.sender.lastName) LIKE LOWER(CONCAT('%', :query, '%'))
                   OR LOWER(e.sender.phone) LIKE LOWER(CONCAT('%', :query, '%'))
                   OR LOWER(e.maskedContent) LIKE LOWER(CONCAT('%', :query, '%')))
            ORDER BY e.createdAt DESC
            """)
    List<ContactMaskingEvent> searchRecent(
            @Param("type") String type,
            @Param("query") String query,
            Pageable pageable
    );
}
