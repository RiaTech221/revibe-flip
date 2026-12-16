package com.revibeflip.dto;

import com.revibeflip.entity.ContactMaskingEvent;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

/**
 * DTOs pour le bot de détection et masquage des coordonnées en messagerie (côté Mainteneur).
 */
public class ContactMaskingDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ContactMaskingEventDto {
        private Long id;
        private Long conversationId;
        private Long messageId;
        private Long senderId;
        private String senderName;
        private String senderPhone;
        private Long recipientId;
        private String recipientName;
        private String detectionType;
        private Integer matchCount;
        private String originalExcerpt;
        private String maskedContent;
        private String sourceChannel;
        private LocalDateTime createdAt;

        public static ContactMaskingEventDto fromEntity(ContactMaskingEvent e) {
            if (e == null) return null;
            return ContactMaskingEventDto.builder()
                    .id(e.getId())
                    .conversationId(e.getConversationId())
                    .messageId(e.getMessageId())
                    .senderId(e.getSender() != null ? e.getSender().getId() : null)
                    .senderName(e.getSender() != null ? e.getSender().getFullName() : "Inconnu")
                    .senderPhone(e.getSender() != null ? e.getSender().getPhone() : null)
                    .recipientId(e.getRecipient() != null ? e.getRecipient().getId() : null)
                    .recipientName(e.getRecipient() != null ? e.getRecipient().getFullName() : null)
                    .detectionType(e.getDetectionType())
                    .matchCount(e.getMatchCount())
                    .originalExcerpt(e.getOriginalExcerpt())
                    .maskedContent(e.getMaskedContent())
                    .sourceChannel(e.getSourceChannel())
                    .createdAt(e.getCreatedAt())
                    .build();
        }
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ContactBotOverviewDto {
        private boolean enabled;
        private long totalEvents;
        private long eventsLast24h;
        private long uniqueSendersCount;
        private List<ContactMaskingEventDto> recentEvents;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ToggleContactBotRequest {
        private boolean enabled;
    }
}
