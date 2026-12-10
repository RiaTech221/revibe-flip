package com.revibeflip.dto;

import com.revibeflip.entity.enums.TextTemplateCategory;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

/**
 * DTOs pour les modèles de textes éditables par le Mainteneur et leur historique de versions.
 */
public class TextTemplateDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AppTextTemplateDto {
        private Long id;
        private String templateKey;
        private TextTemplateCategory category;
        private String label;
        private String description;
        private String title;
        private String body;
        private List<String> availableVariables;
        private Integer currentVersion;
        private String updatedByName;
        private LocalDateTime updatedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AppTextTemplateVersionDto {
        private Long id;
        private Integer versionNumber;
        private String title;
        private String body;
        private String changeSummary;
        private String createdByName;
        private LocalDateTime createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateAppTextTemplateRequest {
        @Size(max = 255, message = "Le titre ne peut pas dépasser 255 caractères.")
        private String title;

        @NotBlank(message = "Le contenu du texte est obligatoire.")
        @Size(max = 4000, message = "Le contenu ne peut pas dépasser 4000 caractères.")
        private String body;

        @Size(max = 255, message = "Le résumé de modification ne peut pas dépasser 255 caractères.")
        private String changeSummary;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class HelpTextEntryDto {
        private String title;
        private String body;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FaqItemVersionDto {
        private Long id;
        private Integer versionNumber;
        private String question;
        private String answer;
        private String category;
        private Integer sortOrder;
        private Boolean isPublished;
        private String changeSummary;
        private String createdByName;
        private LocalDateTime createdAt;
    }
}
