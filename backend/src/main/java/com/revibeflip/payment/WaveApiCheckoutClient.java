package com.revibeflip.payment;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Client HTTP officiel Wave Business Checkout API + vérification cryptographique des webhooks Wave-Signature.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class WaveApiCheckoutClient {

    private static final long WEBHOOK_TOLERANCE_SECONDS = 300L;

    private final WaveProperties waveProperties;
    private final ObjectMapper objectMapper;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(8))
            .build();

    public record WaveCheckoutSessionResult(
            String sessionId,
            String waveLaunchUrl,
            String rawPayload
    ) {}

    public WaveCheckoutSessionResult createCheckoutSession(
            String orderNumber,
            BigDecimal amount,
            String successUrl,
            String errorUrl
    ) {
        if (!waveProperties.isApiConfigured()) {
            throw new IllegalStateException("Clé API Wave (WAVE_API_KEY) non configurée sur le serveur.");
        }

        String baseUrl = waveProperties.getBaseUrl() != null && !waveProperties.getBaseUrl().isBlank()
                ? waveProperties.getBaseUrl().replaceAll("/+$", "")
                : "https://api.wave.com/v1";

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("amount", amount.stripTrailingZeros().toPlainString());
        body.put("currency", "XOF");
        body.put("client_reference", orderNumber);
        body.put("success_url", successUrl);
        body.put("error_url", errorUrl);

        try {
            String jsonBody = objectMapper.writeValueAsString(body);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + "/checkout/sessions"))
                    .timeout(Duration.ofSeconds(12))
                    .header("Authorization", "Bearer " + waveProperties.getApiKey().trim())
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.error("Wave Checkout API erreur HTTP {} pour commande {}", response.statusCode(), orderNumber);
                throw new IllegalStateException("Wave Checkout API a refusé la création de session (HTTP " + response.statusCode() + ").");
            }

            JsonNode node = objectMapper.readTree(response.body());
            String sessionId = node.path("id").asText("");
            String launchUrl = node.path("wave_launch_url").asText("");
            if (sessionId.isBlank() || launchUrl.isBlank() || !launchUrl.startsWith("https://")) {
                throw new IllegalStateException("Réponse Wave Checkout API invalide (lien de paiement manquant).");
            }
            return new WaveCheckoutSessionResult(sessionId, launchUrl, response.body());
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Erreur de communication Wave Checkout API pour commande {}: {}", orderNumber, ex.getMessage());
            throw new IllegalStateException("Impossible de joindre l'API Wave Checkout actuellement. Réessayez ou repassez en mode manuel.");
        }
    }

    /**
     * Vérifie l'en-tête Wave-Signature (format: t=<unix_ts>,v1=<hmac_sha256_hex>) en temps constant.
     */
    public boolean verifyWebhookSignature(String signatureHeader, String rawPayload) {
        if (!waveProperties.isWebhookSecretConfigured() || signatureHeader == null || signatureHeader.isBlank() || rawPayload == null) {
            return false;
        }

        String timestamp = null;
        String providedV1 = null;
        for (String part : signatureHeader.split(",")) {
            String trimmed = part.trim();
            if (trimmed.startsWith("t=")) {
                timestamp = trimmed.substring(2).trim();
            } else if (trimmed.startsWith("v1=")) {
                providedV1 = trimmed.substring(3).trim();
            }
        }
        if (timestamp == null || providedV1 == null || timestamp.isBlank() || providedV1.isBlank()) {
            return false;
        }

        try {
            long ts = Long.parseLong(timestamp);
            long now = Instant.now().getEpochSecond();
            if (Math.abs(now - ts) > WEBHOOK_TOLERANCE_SECONDS) {
                log.warn("Webhook Wave rejeté : horodatage hors fenêtre de tolérance (ts={}, now={})", ts, now);
                return false;
            }
        } catch (NumberFormatException ex) {
            return false;
        }

        String signedPayload = timestamp + rawPayload;
        String expectedHex = hmacSha256Hex(signedPayload, waveProperties.getWebhookSecret().trim());
        return MessageDigest.isEqual(
                expectedHex.getBytes(StandardCharsets.UTF_8),
                providedV1.toLowerCase(java.util.Locale.ROOT).getBytes(StandardCharsets.UTF_8)
        );
    }

    private String hmacSha256Hex(String data, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(raw.length * 2);
            for (byte b : raw) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("Erreur de vérification HMAC Wave", ex);
        }
    }
}
