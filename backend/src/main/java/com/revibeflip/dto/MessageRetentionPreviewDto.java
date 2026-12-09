package com.revibeflip.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Aperçu du nombre de messages éligibles à la suppression avant validation (US-57).
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MessageRetentionPreviewDto {
    private int retentionDays;
    private long eligibleMessageCount;
    private long protectedConversationCount;
}
