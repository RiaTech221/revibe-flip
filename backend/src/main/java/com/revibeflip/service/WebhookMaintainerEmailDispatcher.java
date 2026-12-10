package com.revibeflip.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Implémentation HTTP d'envoi d'alertes email via webhook JSON configurable
 * (ex: relais SMTP HTTP, Resend, SendGrid, Zapier/n8n).
 */
@Component
@Slf4j
public class WebhookMaintainerEmailDispatcher implements MaintainerEmailDispatcher {

    private final RestTemplate restTemplate;

    public WebhookMaintainerEmailDispatcher() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(5000);
        this.restTemplate = new RestTemplate(factory);
    }

    @Override
    public EmailDispatchResult sendEmail(String toEmail, String subject, String body, String webhookUrl) {
        if (toEmail == null || toEmail.isBlank()) {
            return new EmailDispatchResult(false, "Adresse email mainteneur non renseignée.");
        }
        if (webhookUrl == null || webhookUrl.isBlank()) {
            log.warn("Alerte email pour '{}' non expédiée via HTTP (aucun webhook email configuré) : {}", toEmail, subject);
            return new EmailDispatchResult(false, "Webhook email non configuré ; alerte journalisée en interne.");
        }

        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("to", toEmail.trim());
            payload.put("subject", subject);
            payload.put("text", body);
            payload.put("body", body);
            payload.put("source", "ReVibeFliP-MaintainerAlert");

            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(payload, headers);
            ResponseEntity<String> response = restTemplate.postForEntity(webhookUrl.trim(), entity, String.class);
            if (response.getStatusCode().is2xxSuccessful()) {
                return new EmailDispatchResult(true, "Email transmis (HTTP " + response.getStatusCode().value() + ").");
            }
            return new EmailDispatchResult(false, "Réponse HTTP inattendue : " + response.getStatusCode().value());
        } catch (Exception ex) {
            log.error("Échec d'envoi d'alerte email vers {}: {}", toEmail, ex.getMessage());
            return new EmailDispatchResult(false, "Échec d'envoi webhook email : " + sanitizeDetail(ex.getMessage()));
        }
    }

    private String sanitizeDetail(String msg) {
        if (msg == null || msg.isBlank()) {
            return "erreur réseau";
        }
        String cleaned = msg.replaceAll("[\\p{Cntrl}]", " ").trim();
        return cleaned.length() > 180 ? cleaned.substring(0, 180) + "..." : cleaned;
    }
}
