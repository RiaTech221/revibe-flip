package com.revibeflip.entity.enums;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

/**
 * Nature des opérations enregistrées dans le journal financier immuable.
 */
@Getter
@RequiredArgsConstructor
public enum FinancialOperationType {
    PAYMENT_SUBMITTED("Preuve de paiement soumise"),
    PAYMENT_FUNDS_VERIFIED("Fonds récupérés et vérifiés sur Wave"),
    PAYMENT_CONFIRMED("Paiement Wave validé"),
    PAYMENT_REJECTED("Paiement Wave rejeté"),
    PAYMENT_INFO_REQUESTED("Complément d'information paiement demandé"),
    PLATFORM_COMMISSION("Commission plateforme comptabilisée"),
    VALIDATION_FEE("Frais de validation comptabilisés"),
    PAYOUT_REQUESTED("Demande de reversement créée"),
    PAYOUT_COMPLETED("Reversement vendeur effectué"),
    DISPUTE_OPENED("Litige ouvert"),
    DISPUTE_DECISION("Décision d'arbitrage litige"),
    REFUND_AUTHORIZED("Remboursement autorisé"),
    REFUND_PREPARED("Remboursement préparé"),
    REFUND_COMPLETED("Remboursement effectué"),
    CORRECTION("Opération corrective");

    private final String label;
}
