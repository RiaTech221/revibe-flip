package com.revibeflip.sms;

import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.*;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestTemplate;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Client HTTP bas niveau responsable de l'envoi réel vers INTECH SMS et TWILIO.
 * Ne journalise jamais les clés secrètes ni le contenu des codes OTP.
 */
@Component
@Slf4j
public class SmsHttpTransport {

    private static final String TWILIO_API_URL_TEMPLATE =
            "https://api.twilio.com/2010-04-01/Accounts/%s/Messages.json";

    @Getter
    private final RestTemplate restTemplate;

    public SmsHttpTransport() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(8000);
        this.restTemplate = new RestTemplate(factory);
    }

    public void sendIntech(RestTemplate client,
                           String apiUrl,
                           String apiKey,
                           String senderId,
                           String phoneNumber,
                           String message) {
        if (apiUrl == null || apiUrl.isBlank() || apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("Configuration INTECH incomplète (URL ou clé API manquante).");
        }

        String trimmedUrl = apiUrl.trim();
        String trimmedKey = apiKey.trim();
        String sender = (senderId != null && !senderId.isBlank()) ? senderId.trim() : "ReVibeFliP";
        if (sender.length() > 11) {
            sender = sender.substring(0, 11);
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);

        Map<String, Object> body = new LinkedHashMap<>();
        if (trimmedUrl.toLowerCase().contains("intechsms") || isIntechExplicit()) {
            body.put("app_key", trimmedKey);
            body.put("sender", sender);
            body.put("content", message);
            body.put("msisdn", List.of(phoneNumber));
        } else {
            // Compatibilité Intech par défaut pour le fournisseur INTECH
            body.put("app_key", trimmedKey);
            body.put("sender", sender);
            body.put("content", message);
            body.put("msisdn", List.of(phoneNumber));
        }

        executePost(client != null ? client : this.restTemplate, trimmedUrl, new HttpEntity<>(body, headers), phoneNumber, "INTECH");
    }

    public void sendGenericBearer(RestTemplate client,
                                  String apiUrl,
                                  String apiKey,
                                  String senderId,
                                  String phoneNumber,
                                  String message) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(apiKey.trim());

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("to", phoneNumber);
        body.put("sender", senderId);
        body.put("message", message);

        executePost(client != null ? client : this.restTemplate, apiUrl.trim(), new HttpEntity<>(body, headers), phoneNumber, "REST");
    }

    public void sendTwilio(RestTemplate client,
                           String accountSid,
                           String authToken,
                           String fromNumber,
                           String phoneNumber,
                           String message) {
        if (accountSid == null || accountSid.isBlank()
                || authToken == null || authToken.isBlank()
                || fromNumber == null || fromNumber.isBlank()) {
            throw new IllegalStateException("Configuration TWILIO incomplète (Account SID, Auth Token ou numéro d'expédition manquant).");
        }

        String sid = accountSid.trim();
        String token = authToken.trim();
        String from = fromNumber.trim();
        String url = String.format(TWILIO_API_URL_TEMPLATE, sid);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
        headers.setBasicAuth(sid, token);

        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("To", phoneNumber);
        if (from.startsWith("MG")) {
            form.add("MessagingServiceSid", from);
        } else {
            form.add("From", from);
        }
        form.add("Body", message);

        executePost(client != null ? client : this.restTemplate, url, new HttpEntity<>(form, headers), phoneNumber, "TWILIO");
    }

    private void executePost(RestTemplate client,
                             String url,
                             HttpEntity<?> entity,
                             String phoneNumber,
                             String providerLabel) {
        try {
            ResponseEntity<String> response = client.postForEntity(url, entity, String.class);
            if (!response.getStatusCode().is2xxSuccessful()) {
                log.error("Échec envoi SMS {} (HTTP {}) pour {}", providerLabel, response.getStatusCode().value(), maskPhone(phoneNumber));
                throw new IllegalStateException("Impossible d'envoyer le SMS via " + providerLabel + " (HTTP " + response.getStatusCode().value() + ").");
            }
            log.info("SMS envoyé via {} à {}", providerLabel, maskPhone(phoneNumber));
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Erreur technique lors de l'envoi SMS {} à {}: {}", providerLabel, maskPhone(phoneNumber), ex.getMessage());
            throw new IllegalStateException("Échec de l'envoi SMS via " + providerLabel + " : service momentanément indisponible.");
        }
    }

    private boolean isIntechExplicit() {
        return true;
    }

    public static String maskPhone(String phone) {
        if (phone == null || phone.length() < 4) {
            return "***";
        }
        return "***" + phone.substring(phone.length() - 4);
    }
}
