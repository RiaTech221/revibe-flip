package com.revibeflip.payment;

import com.revibeflip.entity.enums.PaymentProviderMode;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Propriétés de configuration Wave Business (mode manuel par défaut, prêt pour future intégration API).
 */
@Component
@ConfigurationProperties(prefix = "revibeflip.wave")
@Getter
@Setter
public class WaveProperties {

    private PaymentProviderMode mode = PaymentProviderMode.WAVE_MANUAL;
    private String paymentLink = "";
    private String merchantName = "ReVibe FliP Wave Business";
    private String merchantPhone = "";
    private String defaultInstructions = "Effectuez votre paiement Wave du montant exact pour votre commande, puis saisissez l'identifiant / référence de transaction affiché dans votre reçu Wave ci-dessous.";

    // Champs dédiés à l'intégration directe API Wave Checkout + Webhook
    private String apiKey = "";
    private String webhookSecret = "";
    private String baseUrl = "https://api.wave.com/v1";
    private String successUrl = "http://localhost:5173/payment/success";
    private String errorUrl = "http://localhost:5173/payment/cancel";

    public boolean isPaymentLinkConfigured() {
        return paymentLink != null && paymentLink.trim().regionMatches(true, 0, "https://", 0, 8);
    }

    public String resolvePaymentLink(java.math.BigDecimal amount, String orderNumber) {
        if (!isPaymentLinkConfigured()) {
            return null;
        }
        String link = paymentLink.trim();
        if (amount != null) {
            link = link.replace("{amount}", amount.stripTrailingZeros().toPlainString());
        } else {
            link = link.replaceAll("([?&])[^=&?]*=\\{amount\\}&?", "$1")
                    .replace("{amount}", "")
                    .replaceAll("[?&]+$", "");
        }
        if (orderNumber != null && !orderNumber.isBlank()) {
            String encoded = java.net.URLEncoder.encode(orderNumber.trim(), java.nio.charset.StandardCharsets.UTF_8);
            link = link.replace("{orderNumber}", encoded);
        } else {
            link = link.replaceAll("([?&])[^=&?]*=\\{orderNumber\\}&?", "$1")
                    .replace("{orderNumber}", "")
                    .replaceAll("[?&]+$", "");
        }
        return link;
    }

    public boolean isApiConfigured() {
        return apiKey != null && !apiKey.isBlank();
    }

    public boolean isWebhookSecretConfigured() {
        return webhookSecret != null && !webhookSecret.isBlank();
    }

    public boolean isApiCheckoutReady() {
        return isApiConfigured() && isWebhookSecretConfigured();
    }
}
