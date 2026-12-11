package com.revibeflip.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

/**
 * DTOs dédiés au tableau de bord de santé de la plateforme (US-45).
 */
public class PlatformHealthDtos {

    public enum ServiceHealthStatus {
        GREEN,
        ORANGE,
        RED
    }

    public enum PlatformServiceKey {
        API,
        DATABASE,
        SMS,
        PAYTECH,
        CLOUDINARY,
        WEBSOCKET
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ServiceHealthDto {
        private PlatformServiceKey serviceKey;
        private String label;
        private String description;
        private ServiceHealthStatus status;
        private String statusLabel;
        private boolean configured;
        private Long latencyMs;
        private String summary;
        private String detail;
        private LocalDateTime lastCheckedAt;
        private LocalDateTime lastTestedAt;
        private boolean testSupported;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PlatformHealthDashboardDto {
        private ServiceHealthStatus overallStatus;
        private String overallLabel;
        private String deployedVersion;
        private LocalDateTime lastDeployedAt;
        private LocalDateTime serverStartedAt;
        private long uptimeSeconds;
        private String environment;
        private String commitSha;
        private LocalDateTime checkedAt;
        private List<ServiceHealthDto> services;
    }
}
