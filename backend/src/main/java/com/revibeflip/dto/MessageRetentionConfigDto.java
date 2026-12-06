package com.revibeflip.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * Configuration de suppression automatique des anciens messages (US-57).
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MessageRetentionConfigDto {
    private boolean enabled;
    private int retentionDays;
    private int minDays;
    private int maxDays;
    private LocalDateTime lastPurgeAt;
    private Long lastPurgeDeletedCount;
}
