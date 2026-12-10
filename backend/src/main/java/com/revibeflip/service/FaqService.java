package com.revibeflip.service;

import com.revibeflip.dto.FaqItemDto;
import com.revibeflip.dto.FaqItemRequest;
import com.revibeflip.dto.TextTemplateDtos.FaqItemVersionDto;
import com.revibeflip.entity.FaqItem;
import com.revibeflip.entity.FaqItemVersion;
import com.revibeflip.entity.User;
import com.revibeflip.repository.FaqItemRepository;
import com.revibeflip.repository.FaqItemVersionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Service de gestion de la foire aux questions (FAQ) dynamique par catégorie avec historique de versions.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class FaqService {

    private final FaqItemRepository faqItemRepository;

    @Autowired(required = false)
    private FaqItemVersionRepository faqItemVersionRepository;

    @Autowired(required = false)
    private AdminService adminService;

    @Transactional(readOnly = true)
    public List<FaqItemDto> getPublishedFaqItems() {
        return faqItemRepository.findByIsPublishedTrueOrderBySortOrderAscIdAsc()
                .stream().map(this::toDto).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<FaqItemDto> adminGetAllFaqItems() {
        return faqItemRepository.findAllByOrderBySortOrderAscIdAsc()
                .stream().map(this::toDto).collect(Collectors.toList());
    }

    @Transactional
    public FaqItemDto adminCreateFaqItem(FaqItemRequest request, User admin) {
        FaqItem item = FaqItem.builder()
                .question(request.getQuestion().trim())
                .answer(request.getAnswer().trim())
                .category(request.getCategory() != null && !request.getCategory().isBlank()
                        ? request.getCategory().trim() : "Général")
                .sortOrder(request.getSortOrder() != null ? request.getSortOrder() : 0)
                .isPublished(request.getIsPublished() != null ? request.getIsPublished() : true)
                .createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now())
                .build();

        FaqItem saved = faqItemRepository.save(item);
        recordVersion(saved, 1, "Création initiale de la question FAQ", admin);
        if (adminService != null) {
            adminService.logAdminAction(admin, "FAQ_CREATE", "FAQ_ITEM", String.valueOf(saved.getId()),
                    "Création de la question FAQ '" + saved.getQuestion() + "'");
        }
        return toDto(saved);
    }

    @Transactional
    public FaqItemDto adminUpdateFaqItem(Long id, FaqItemRequest request, User admin) {
        FaqItem item = faqItemRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Question FAQ introuvable."));

        ensureBaselineVersion(item);

        item.setQuestion(request.getQuestion().trim());
        item.setAnswer(request.getAnswer().trim());
        if (request.getCategory() != null) item.setCategory(request.getCategory().trim());
        if (request.getSortOrder() != null) item.setSortOrder(request.getSortOrder());
        if (request.getIsPublished() != null) item.setIsPublished(request.getIsPublished());
        item.setUpdatedAt(LocalDateTime.now());

        FaqItem saved = faqItemRepository.save(item);
        int nextVersion = nextVersionNumber(saved.getId());
        recordVersion(saved, nextVersion, "Modification v" + nextVersion, admin);
        if (adminService != null) {
            adminService.logAdminAction(admin, "FAQ_UPDATE", "FAQ_ITEM", String.valueOf(saved.getId()),
                    "Modification v" + nextVersion + " de la question FAQ '" + saved.getQuestion() + "'");
        }
        return toDto(saved);
    }

    @Transactional
    public List<FaqItemVersionDto> adminGetFaqVersions(Long id) {
        FaqItem item = faqItemRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Question FAQ introuvable."));
        ensureBaselineVersion(item);
        if (faqItemVersionRepository == null) {
            return List.of();
        }
        return faqItemVersionRepository.findByFaqItemIdOrderByVersionNumberDesc(id)
                .stream().map(this::toVersionDto).collect(Collectors.toList());
    }

    @Transactional
    public FaqItemDto adminRestoreFaqVersion(Long id, Integer versionNumber, User admin) {
        if (faqItemVersionRepository == null) {
            throw new IllegalStateException("Historique de versions FAQ indisponible.");
        }
        FaqItem item = faqItemRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Question FAQ introuvable."));

        FaqItemVersion target = faqItemVersionRepository.findByFaqItemIdAndVersionNumber(id, versionNumber)
                .orElseThrow(() -> new IllegalArgumentException("Version " + versionNumber + " introuvable pour cette question FAQ."));

        item.setQuestion(target.getQuestion());
        item.setAnswer(target.getAnswer());
        item.setCategory(target.getCategory());
        item.setSortOrder(target.getSortOrder());
        item.setIsPublished(target.getIsPublished());
        item.setUpdatedAt(LocalDateTime.now());

        FaqItem saved = faqItemRepository.save(item);
        int nextVersion = nextVersionNumber(saved.getId());
        recordVersion(saved, nextVersion, "Restauration depuis la version " + versionNumber, admin);

        if (adminService != null) {
            adminService.logAdminAction(admin, "FAQ_RESTORE", "FAQ_ITEM", String.valueOf(saved.getId()),
                    "Restauration de la question FAQ vers la version " + versionNumber + " (nouvelle v" + nextVersion + ")");
        }
        return toDto(saved);
    }

    @Transactional
    public void adminDeleteFaqItem(Long id, User admin) {
        if (faqItemVersionRepository != null) {
            faqItemVersionRepository.deleteByFaqItemId(id);
        }
        faqItemRepository.deleteById(id);
        if (adminService != null) {
            adminService.logAdminAction(admin, "FAQ_DELETE", "FAQ_ITEM", String.valueOf(id),
                    "Suppression de la question FAQ " + id);
        }
    }

    private void ensureBaselineVersion(FaqItem item) {
        if (faqItemVersionRepository == null) return;
        if (faqItemVersionRepository.findByFaqItemIdOrderByVersionNumberDesc(item.getId()).isEmpty()) {
            recordVersion(item, 1, "Version initiale", null);
        }
    }

    private int nextVersionNumber(Long faqItemId) {
        if (faqItemVersionRepository == null) return 1;
        List<FaqItemVersion> versions = faqItemVersionRepository.findByFaqItemIdOrderByVersionNumberDesc(faqItemId);
        return versions.isEmpty() ? 1 : (versions.get(0).getVersionNumber() + 1);
    }

    private void recordVersion(FaqItem item, int versionNumber, String summary, User actor) {
        if (faqItemVersionRepository == null) return;
        faqItemVersionRepository.save(FaqItemVersion.builder()
                .faqItem(item)
                .versionNumber(versionNumber)
                .question(item.getQuestion())
                .answer(item.getAnswer())
                .category(item.getCategory())
                .sortOrder(item.getSortOrder())
                .isPublished(item.getIsPublished())
                .changeSummary(summary)
                .createdBy(actor)
                .createdAt(LocalDateTime.now())
                .build());
    }

    private FaqItemDto toDto(FaqItem f) {
        return FaqItemDto.builder()
                .id(f.getId())
                .question(f.getQuestion())
                .answer(f.getAnswer())
                .category(f.getCategory())
                .sortOrder(f.getSortOrder())
                .isPublished(f.getIsPublished())
                .createdAt(f.getCreatedAt())
                .updatedAt(f.getUpdatedAt())
                .build();
    }

    private FaqItemVersionDto toVersionDto(FaqItemVersion v) {
        return FaqItemVersionDto.builder()
                .id(v.getId())
                .versionNumber(v.getVersionNumber())
                .question(v.getQuestion())
                .answer(v.getAnswer())
                .category(v.getCategory())
                .sortOrder(v.getSortOrder())
                .isPublished(v.getIsPublished())
                .changeSummary(v.getChangeSummary())
                .createdByName(v.getCreatedBy() != null ? v.getCreatedBy().getFullName() : null)
                .createdAt(v.getCreatedAt())
                .build();
    }
}
