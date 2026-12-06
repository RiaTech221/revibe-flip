package com.revibeflip.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Requête de mise à jour de la suppression automatique des anciens messages (US-57).
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateMessageRetentionRequest {
    private Boolean enabled;
    private Integer retentionDays;
}
