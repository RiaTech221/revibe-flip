package com.revibeflip.payment;

import com.revibeflip.entity.enums.PaymentProviderMode;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Contrat abstrait pour l'encaissement Wave (découplé du transport manuel vs future API Wave Business).
 */
public interface WavePaymentProvider {

    PaymentProviderMode getMode();

    WavePaymentInstructions createPaymentInstructions(WavePaymentRequest request);

    WaveTransactionLookup lookupTransaction(String waveReference);

    record WavePaymentRequest(
            Long orderId,
            String orderNumber,
            String paymentReference,
            BigDecimal amount,
            String currency,
            String buyerName,
            String buyerPhone
    ) {}

    record WavePaymentInstructions(
            PaymentProviderMode mode,
            String merchantName,
            String merchantPhone,
            String uniqueOrderReference,
            BigDecimal amount,
            String currency,
            String instructionsText,
            String checkoutRedirectUrl
    ) {}

    record WaveTransactionLookup(
            boolean supported,
            boolean found,
            String waveReference,
            String externalStatus,
            BigDecimal amount,
            LocalDateTime paidAt,
            String message
    ) {}
}
