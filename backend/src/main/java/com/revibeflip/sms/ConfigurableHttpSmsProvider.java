package com.revibeflip.sms;

import com.revibeflip.entity.enums.SmsProviderType;
import com.revibeflip.service.OtpSmsConfigService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.util.Arrays;

/**
 * Implémentation dynamique de {@link SmsProvider} supportant INTECH et TWILIO,
 * pilotée en base depuis le dashboard mainteneur avec repli sur les variables d'environnement.
 * Ne journalise jamais le contenu du message/OTP ni les clés secrètes.
 */
@Component
@Slf4j
public class ConfigurableHttpSmsProvider implements SmsProvider {

    private final SmsProperties properties;
    private final Environment environment;
    private final RestTemplate restTemplate;
    private final SmsHttpTransport transport;

    @Autowired(required = false)
    private OtpSmsConfigService otpSmsConfigService;

    public ConfigurableHttpSmsProvider(SmsProperties properties, Environment environment) {
        this.properties = properties;
        this.environment = environment;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(8000);
        this.restTemplate = new RestTemplate(factory);
        this.transport = new SmsHttpTransport();
    }

    @Override
    public boolean isConfigured() {
        if (otpSmsConfigService != null) {
            return otpSmsConfigService.getRuntimeConfig().isActiveProviderConfigured();
        }
        return properties.isConfigured();
    }

    @Override
    public void sendSms(String phoneNumber, String message) {
        if (otpSmsConfigService != null) {
            OtpSmsConfigService.RuntimeSmsConfig cfg = otpSmsConfigService.getRuntimeConfig();
            if (!cfg.isActiveProviderConfigured()) {
                handleUnconfigured(phoneNumber);
                return;
            }
            if (cfg.activeProvider() == SmsProviderType.TWILIO) {
                transport.sendTwilio(restTemplate, cfg.twilioAccountSid(), cfg.twilioAuthToken(), cfg.twilioFromNumber(), phoneNumber, message);
            } else {
                transport.sendIntech(restTemplate, cfg.intechApiUrl(), cfg.intechApiKey(), cfg.intechSenderId(), phoneNumber, message);
            }
            return;
        }

        // Repli direct sur SmsProperties (tests unitaires isolés sans contexte Spring complet)
        if (!properties.isConfigured()) {
            handleUnconfigured(phoneNumber);
            return;
        }

        if (isIntechProvider()) {
            transport.sendIntech(restTemplate, properties.getApiUrl(), properties.getApiKey(), properties.getSenderId(), phoneNumber, message);
        } else {
            transport.sendGenericBearer(restTemplate, properties.getApiUrl(), properties.getApiKey(), properties.getSenderId(), phoneNumber, message);
        }
    }

    private void handleUnconfigured(String phoneNumber) {
        boolean isProd = environment != null && Arrays.asList(environment.getActiveProfiles()).contains("prod");
        if (isProd) {
            throw new IllegalStateException("Le fournisseur SMS n'est pas configuré en production.");
        }
        log.warn("SMS non envoyé (fournisseur SMS non configuré hors production) pour {}", SmsHttpTransport.maskPhone(phoneNumber));
    }

    private boolean isIntechProvider() {
        String provider = properties.getProvider() != null ? properties.getProvider().trim().toLowerCase() : "";
        String url = properties.getApiUrl() != null ? properties.getApiUrl().trim().toLowerCase() : "";
        return provider.contains("intech") || url.contains("intechsms");
    }
}
