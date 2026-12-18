package com.revibeflip.entity.enums;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

/**
 * Types d'anomalies détectées lors du rapprochement avec le compte Wave Business.
 */
@Getter
@RequiredArgsConstructor
public enum ReconciliationAnomalyType {
    WAVE_PAYMENT_MISSING_IN_APP("Paiement reçu sur Wave mais non enregistré dans RevibeFlip"),
    APP_PAYMENT_MISSING_IN_WAVE("Paiement déclaré par l'acheteur mais non retrouvé dans Wave"),
    AMOUNT_MISMATCH("Montant incorrect entre Wave et RevibeFlip"),
    WRONG_ORDER_MATCH("Paiement associé à une mauvaise commande"),
    APP_PAYOUT_MISSING_IN_WAVE("Reversement enregistré mais non retrouvé dans Wave"),
    PAYOUT_AMOUNT_GAP("Écart entre le montant attendu et le montant réellement transféré");

    private final String label;
}
