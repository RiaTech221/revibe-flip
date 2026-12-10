package com.revibeflip.repository;

import com.revibeflip.entity.AppTextTemplate;
import com.revibeflip.entity.enums.TextTemplateCategory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface AppTextTemplateRepository extends JpaRepository<AppTextTemplate, Long> {

    Optional<AppTextTemplate> findByTemplateKey(String templateKey);

    List<AppTextTemplate> findAllByOrderByCategoryAscTemplateKeyAsc();

    List<AppTextTemplate> findByCategoryOrderByTemplateKeyAsc(TextTemplateCategory category);
}
