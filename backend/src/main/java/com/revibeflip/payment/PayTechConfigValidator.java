package com.revibeflip.payment;

import com.revibeflip.entity.enums.PaymentProviderMode;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Validateur de configuration paiement au démarrage en production.
 * En mode Wave Business manuel (par défaut), PayTech n'est pas requis.
 */
@Component
@Profile("prod")
@Slf4j
public class PayTechConfigValidator {

    private final PayTechProperties properties;

    @Autowired(required = false)
    private WaveProperties waveProperties;

    public PayTechConfigValidator(PayTechProperties properties) {
        this.properties = properties;
    }

    @PostConstruct
    public void validate() {
        if (waveProperties != null && waveProperties.getMode() != PaymentProviderMode.PAYTECH_LEGACY) {
            log.info("Mode paiement actif : {} (PayTech désactivé).", waveProperties.getMode());
            return;
        }
        if (!properties.isConfigured()) {
            throw new IllegalStateException(
                    "Configuration PayTech incomplète en production. " +
                    "Vérifiez PAYTECH_API_KEY, PAYTECH_API_SECRET, PAYTECH_ENV, PAYTECH_IPN_URL, PAYTECH_SUCCESS_URL et PAYTECH_CANCEL_URL."
            );
        }
        if (!"test".equalsIgnoreCase(properties.getEnv()) && !"prod".equalsIgnoreCase(properties.getEnv())) {
            throw new IllegalStateException("PAYTECH_ENV doit valoir 'test' ou 'prod'.");
        }
        // SEC-02 : En production, restreindre les IP émettrices des webhooks est obligatoire pour éviter le contournement silencieux
        if (properties.getAllowedIpList().isEmpty()) {
            throw new IllegalStateException("PAYTECH_ALLOWED_IPS doit être configuré en production pour restreindre les webhooks IPN PayTech.");
        }
        log.info("Configuration PayTech validée (environnement: {}).", properties.getEnv());
    }
}
