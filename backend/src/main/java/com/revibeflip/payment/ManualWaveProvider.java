package com.revibeflip.payment;

import com.revibeflip.entity.PlatformSetting;
import com.revibeflip.entity.enums.PaymentProviderMode;
import com.revibeflip.repository.PlatformSettingRepository;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;

/**
 * Implémentation Wave Business manuelle (sans appel API externe ni PayTech).
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class ManualWaveProvider implements WavePaymentProvider, WavePayoutProvider {

    private static final String LEGACY_PLACEHOLDER_PHONE = "+221 77 000 00 00";

    private final WaveProperties waveProperties;
    private final PlatformSettingRepository platformSettingRepository;

    @PostConstruct
    void logWaveStartupConfig() {
        log.info(
                "Wave Business initialisé : mode={}, paymentLinkConfigured={}, merchantPhoneConfigured={}",
                getMode(),
                waveProperties.isPaymentLinkConfigured(),
                waveProperties.getMerchantPhone() != null && !waveProperties.getMerchantPhone().isBlank()
        );
    }

    @Override
    public PaymentProviderMode getMode() {
        return waveProperties.getMode() != null ? waveProperties.getMode() : PaymentProviderMode.WAVE_MANUAL;
    }

    public String resolveMerchantName(PlatformSetting setting) {
        if (setting != null && setting.getWaveMerchantName() != null && !setting.getWaveMerchantName().isBlank()) {
            return setting.getWaveMerchantName().trim();
        }
        return waveProperties.getMerchantName() != null && !waveProperties.getMerchantName().isBlank()
                ? waveProperties.getMerchantName().trim()
                : "ReVibe FliP Wave Business";
    }

    public String resolveMerchantPhone(PlatformSetting setting) {
        if (setting != null && setting.getWaveMerchantPhone() != null && !setting.getWaveMerchantPhone().isBlank()) {
            String candidate = setting.getWaveMerchantPhone().trim();
            if (!LEGACY_PLACEHOLDER_PHONE.equals(candidate)) {
                return candidate;
            }
        }
        return waveProperties.getMerchantPhone() != null ? waveProperties.getMerchantPhone().trim() : "";
    }

    public String resolveCustomInstructions(PlatformSetting setting) {
        if (setting != null && setting.getWavePaymentInstructions() != null && !setting.getWavePaymentInstructions().isBlank()) {
            return setting.getWavePaymentInstructions().trim();
        }
        return waveProperties.getDefaultInstructions();
    }

    public String resolvePaymentLink(java.math.BigDecimal amount, String orderNumber) {
        return waveProperties.resolvePaymentLink(amount, orderNumber);
    }

    public boolean isPaymentLinkConfigured() {
        return waveProperties.isPaymentLinkConfigured();
    }

    @Override
    public WavePaymentInstructions createPaymentInstructions(WavePaymentRequest request) {
        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc().orElse(null);

        String merchantName = resolveMerchantName(setting);
        String merchantPhone = resolveMerchantPhone(setting);
        String customInstructions = resolveCustomInstructions(setting);
        String paymentLink = resolvePaymentLink(request.amount(), request.orderNumber());

        String amountText = request.amount() != null ? request.amount().toPlainString() : "0";
        String currency = request.currency() != null ? request.currency() : "FCFA";
        String accountSuffix = !merchantPhone.isBlank()
                ? String.format(" Compte Wave Business : %s (%s).", merchantName, merchantPhone)
                : String.format(" Bénéficiaire : %s.", merchantName);

        String fullInstructions = String.format(
                "%s Référence unique à mentionner : %s. Montant exact : %s %s.%s",
                customInstructions,
                request.orderNumber(),
                amountText,
                currency,
                accountSuffix
        );

        return new WavePaymentInstructions(
                getMode(),
                merchantName,
                merchantPhone,
                request.orderNumber(),
                request.amount(),
                currency,
                fullInstructions,
                paymentLink
        );
    }

    @Override
    public WaveTransactionLookup lookupTransaction(String waveReference) {
        return new WaveTransactionLookup(
                false,
                false,
                waveReference,
                "MANUAL_VERIFICATION_REQUIRED",
                null,
                null,
                "Vérification manuelle requise depuis l'espace Wave Business par le Gestionnaire financier."
        );
    }

    @Override
    public WavePayoutResult executePayout(WavePayoutRequest request) {
        return new WavePayoutResult(
                false,
                false,
                null,
                "Mode Wave manuel actif : exécutez le virement depuis Wave Business puis enregistrez la référence de transaction."
        );
    }

    @Override
    public WaveBalanceSnapshot fetchMerchantBalance() {
        PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc().orElse(null);
        return new WaveBalanceSnapshot(
                false,
                setting != null ? setting.getWaveBusinessReportedBalance() : null,
                setting != null ? setting.getWaveBalanceUpdatedAt() : null,
                "Solde Wave Business déclaré manuellement (hors synchronisation API)"
        );
    }

    @Override
    public List<WaveExternalStatementItem> fetchStatementItems(LocalDateTime from, LocalDateTime to) {
        return Collections.emptyList();
    }
}
