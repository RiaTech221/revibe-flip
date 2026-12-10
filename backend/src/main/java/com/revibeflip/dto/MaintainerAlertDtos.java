package com.revibeflip.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * DTOs pour la configuration et le journal des alertes mainteneur (Email / SMS).
 */
public class MaintainerAlertDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AlertConfigDto {
        private boolean enabled;
        private String alertEmail;
        private String alertPhone;
        private boolean emailEnabled;
        private boolean smsEnabled;
        private boolean hasEmailWebhook;
        private String emailWebhookHost;
        private int paymentFailureThreshold;
        private int paymentFailureWindowMinutes;
        private int cooldownMinutes;
        private String updatedByName;
        private LocalDateTime updatedAt;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateAlertConfigRequest {
        private Boolean enabled;

        @Size(max = 180)
        private String alertEmail;

        @Size(max = 40)
        private String alertPhone;

        private Boolean emailEnabled;
        private Boolean smsEnabled;

        @Size(max = 255)
        private String emailWebhookUrl;

        @Min(1)
        @Max(50)
        private Integer paymentFailureThreshold;

        @Min(1)
        @Max(120)
        private Integer paymentFailureWindowMinutes;

        @Min(0)
        @Max(120)
        private Integer cooldownMinutes;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AlertEventDto {
        private Long id;
        private String alertType;
        private String severity;
        private String title;
        private String message;
        private String channel;
        private String recipient;
        private String deliveryStatus;
        private String deliveryDetail;
        private String trackingId;
        private LocalDateTime createdAt;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SendTestAlertRequest {
        @Size(max = 20)
        private String channel; // AUTO, EMAIL, SMS, BOTH

        @Size(max = 180)
        private String recipient;
    }
}
