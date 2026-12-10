package com.revibeflip.repository;

import com.revibeflip.entity.AppTextTemplateVersion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface AppTextTemplateVersionRepository extends JpaRepository<AppTextTemplateVersion, Long> {

    List<AppTextTemplateVersion> findByTemplateIdOrderByVersionNumberDesc(Long templateId);

    Optional<AppTextTemplateVersion> findByTemplateIdAndVersionNumber(Long templateId, Integer versionNumber);
}
