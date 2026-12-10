package com.revibeflip.repository;

import com.revibeflip.entity.FaqItemVersion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface FaqItemVersionRepository extends JpaRepository<FaqItemVersion, Long> {

    List<FaqItemVersion> findByFaqItemIdOrderByVersionNumberDesc(Long faqItemId);

    Optional<FaqItemVersion> findByFaqItemIdAndVersionNumber(Long faqItemId, Integer versionNumber);

    void deleteByFaqItemId(Long faqItemId);
}
