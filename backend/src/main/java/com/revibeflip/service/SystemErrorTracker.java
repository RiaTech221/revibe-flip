package com.revibeflip.service;

import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ConcurrentLinkedDeque;

/**
 * Collecteur léger en mémoire des erreurs système et incidents critiques
 * pour consultation, filtrage et diagnostic depuis l'espace mainteneur.
 */
@Component
public class SystemErrorTracker {

    public static final String LEVEL_CRITICAL = "CRITICAL";
    public static final String LEVEL_ERROR = "ERROR";
    public static final String LEVEL_WARN = "WARN";

    private static final int MAX_EVENTS = 250;

    public record SystemErrorEvent(
            String id,
            String level,
            String category,
            String source,
            String message,
            String trackingId,
            LocalDateTime occurredAt
    ) {}

    private final ConcurrentLinkedDeque<SystemErrorEvent> events = new ConcurrentLinkedDeque<>();

    public void recordError(String category, String source, String rawMessage, String trackingId) {
        recordError(inferLevel(category), category, source, rawMessage, trackingId);
    }

    public void recordError(String level, String category, String source, String rawMessage, String trackingId) {
        String safeLevel = normalizeLevel(level);
        String safeMessage = sanitizeMessage(rawMessage);
        String safeSource = sanitizeField(source, 120);
        String safeCategory = sanitizeField(category, 40);
        String safeTrackingId = normalizeTrackingId(trackingId);

        events.addFirst(new SystemErrorEvent(
                UUID.randomUUID().toString(),
                safeLevel,
                safeCategory,
                safeSource,
                safeMessage,
                safeTrackingId,
                LocalDateTime.now()
        ));

        while (events.size() > MAX_EVENTS) {
            events.pollLast();
        }
    }

    public List<SystemErrorEvent> getRecentErrors() {
        return new ArrayList<>(events);
    }

    public List<SystemErrorEvent> getRecentErrors(
            String level,
            String category,
            String query,
            LocalDate fromDate,
            LocalDate toDate
    ) {
        String normalizedLevel = level != null && !level.isBlank() && !"ALL".equalsIgnoreCase(level)
                ? level.trim().toUpperCase(Locale.ROOT)
                : null;
        String normalizedCategory = category != null && !category.isBlank() && !"ALL".equalsIgnoreCase(category)
                ? category.trim().toUpperCase(Locale.ROOT)
                : null;
        String normalizedQuery = query != null && !query.isBlank()
                ? query.trim().toLowerCase(Locale.ROOT)
                : null;

        List<SystemErrorEvent> filtered = new ArrayList<>();
        for (SystemErrorEvent evt : events) {
            if (normalizedLevel != null && !normalizedLevel.equalsIgnoreCase(evt.level())) {
                continue;
            }
            if (normalizedCategory != null && !normalizedCategory.equalsIgnoreCase(evt.category())) {
                continue;
            }
            if (fromDate != null && evt.occurredAt().toLocalDate().isBefore(fromDate)) {
                continue;
            }
            if (toDate != null && evt.occurredAt().toLocalDate().isAfter(toDate)) {
                continue;
            }
            if (normalizedQuery != null) {
                boolean matches = (evt.trackingId() != null && evt.trackingId().toLowerCase(Locale.ROOT).contains(normalizedQuery))
                        || (evt.source() != null && evt.source().toLowerCase(Locale.ROOT).contains(normalizedQuery))
                        || (evt.category() != null && evt.category().toLowerCase(Locale.ROOT).contains(normalizedQuery))
                        || (evt.message() != null && evt.message().toLowerCase(Locale.ROOT).contains(normalizedQuery))
                        || (evt.level() != null && evt.level().toLowerCase(Locale.ROOT).contains(normalizedQuery));
                if (!matches) {
                    continue;
                }
            }
            filtered.add(evt);
        }
        return filtered;
    }

    public int clearErrors() {
        int count = events.size();
        events.clear();
        return count;
    }

    private String inferLevel(String category) {
        if (category == null) {
            return LEVEL_ERROR;
        }
        String upper = category.trim().toUpperCase(Locale.ROOT);
        if (upper.contains("DATABASE_ERROR") || upper.contains("SERVICE_DOWN") || upper.contains("LEDGER_MISMATCH") || upper.contains("CRITICAL")) {
            return LEVEL_CRITICAL;
        }
        if (upper.contains("CONFLICT") || upper.contains("WARN") || upper.contains("TIMEOUT")) {
            return LEVEL_WARN;
        }
        return LEVEL_ERROR;
    }

    private String normalizeLevel(String level) {
        if (level == null || level.isBlank()) {
            return LEVEL_ERROR;
        }
        String upper = level.trim().toUpperCase(Locale.ROOT);
        return switch (upper) {
            case LEVEL_CRITICAL, LEVEL_ERROR, LEVEL_WARN -> upper;
            default -> LEVEL_ERROR;
        };
    }

    private String normalizeTrackingId(String trackingId) {
        if (trackingId != null && !trackingId.isBlank()) {
            return sanitizeField(trackingId, 80);
        }
        return "TRK-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
    }

    private String sanitizeMessage(String raw) {
        if (raw == null || raw.isBlank()) {
            return "Erreur interne sans message détaillé.";
        }
        String cleaned = raw.replaceAll("[\\p{Cntrl}]", " ").trim();
        return cleaned.length() > 300 ? cleaned.substring(0, 300) + "..." : cleaned;
    }

    private String sanitizeField(String raw, int maxLen) {
        if (raw == null || raw.isBlank()) {
            return "SYSTEM";
        }
        String cleaned = raw.replaceAll("[\\p{Cntrl}]", " ").trim();
        return cleaned.length() > maxLen ? cleaned.substring(0, maxLen) : cleaned;
    }
}
