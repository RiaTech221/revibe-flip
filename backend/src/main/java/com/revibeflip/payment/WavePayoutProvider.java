package com.revibeflip.payment;

import com.revibeflip.entity.enums.PaymentProviderMode;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Contrat abstrait pour les reversements vendeurs, consultation de solde et relevés Wave Business.
 * Permet d'opérer en mode manuel aujourd'hui et de brancher les API Wave Business ultérieurement sans réécriture métier.
 */
public interface WavePayoutProvider {

    PaymentProviderMode getMode();

    WavePayoutResult executePayout(WavePayoutRequest request);

    WaveBalanceSnapshot fetchMerchantBalance();

    List<WaveExternalStatementItem> fetchStatementItems(LocalDateTime from, LocalDateTime to);

    record WavePayoutRequest(
            String payoutReference,
            String orderNumber,
            BigDecimal amount,
            String currency,
            String beneficiaryName,
            String beneficiaryPhone
    ) {}

    record WavePayoutResult(
            boolean automated,
            boolean completed,
            String externalReference,
            String statusMessage
    ) {}

    record WaveBalanceSnapshot(
            boolean liveApiAvailable,
            BigDecimal balance,
            LocalDateTime updatedAt,
            String sourceLabel
    ) {}

    record WaveExternalStatementItem(
            String waveReference,
            String direction,
            BigDecimal amount,
            String counterpartyPhone,
            LocalDateTime transactionDate
    ) {}
}
