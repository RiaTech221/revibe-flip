package com.revibeflip.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * DTOs dédiés à la console de maintenance et récupération d'incidents.
 */
public class MaintenanceDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BlockedPayoutDto {
        private Long paymentId;
        private Long orderId;
        private String orderNumber;
        private String orderStatus;
        private String payoutStatus;
        private String escrowStatus;
        private String paymentMethod;
        private BigDecimal sellerPayout;
        private String sellerName;
        private String sellerPhone;
        private String payoutReference;
        private boolean retryable;
        private LocalDateTime createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MaintenanceUserDto {
        private Long id;
        private String fullName;
        private String phone;
        private String email;
        private String role;
        private Boolean isVerified;
        private Boolean isSuspended;
        private Integer otpAttempts;
        private Integer resetOtpAttempts;
        private Integer failedLoginAttempts;
        private LocalDateTime lockedUntil;
        private Boolean rateLimited;
        private Boolean otpBlocked;
        private Boolean loginLocked;
        private Integer tokenVersion;
        private Long activeSessionCount;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RateLimitEntryDto {
        private Long id;
        private String bucketKey;
        private Integer requestCount;
        private LocalDateTime windowStart;
        private LocalDateTime lastSentAt;
        private LocalDateTime blockedUntil;
        private boolean currentlyBlocked;
        private LocalDateTime updatedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SystemErrorDto {
        private String id;
        private String level;
        private String category;
        private String source;
        private String message;
        private String trackingId;
        private LocalDateTime occurredAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SystemHealthDto {
        private boolean databaseOk;
        private boolean maintenanceMode;
        private long stalePendingPayments;
        private long blockedPayoutCount;
        private long blockedUsersCount;
        private long activeSessionsTotal;
        private long recentErrorsCount;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MaintenanceOverviewDto {
        private SystemHealthDto health;
        private List<BlockedPayoutDto> blockedPayouts;
        private List<MaintenanceUserDto> blockedUsers;
        private List<MaintenanceUserDto> users;
        private List<RateLimitEntryDto> rateLimitEntries;
        private List<SystemErrorDto> recentErrors;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PayoutRetryResultDto {
        private Long orderId;
        private String orderNumber;
        private String payoutReference;
        private boolean accepted;
        private String payoutStatus;
        private String escrowStatus;
        private String message;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ForceLogoutResultDto {
        private Long userId;
        private String fullName;
        private long revokedRefreshTokens;
        private int newTokenVersion;
        private String message;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UnblockUserRequest {
        private String ipAddress;
    }
}
