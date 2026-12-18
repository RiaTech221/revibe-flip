package com.revibeflip.entity.enums;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

/**
 * Statut du cycle de vie d'un litige financier sur commande.
 */
@Getter
@RequiredArgsConstructor
public enum DisputeStatus {
    OPEN("Ouvert"),
    UNDER_REVIEW("En cours d'analyse"),
    INFO_REQUESTED("Informations complémentaires demandées"),
    RESOLVED_PAYOUT_AUTHORIZED("Résolu — Reversement autorisé"),
    RESOLVED_REFUND_AUTHORIZED("Résolu — Remboursement autorisé"),
    REJECTED("Réclamation rejetée");

    private final String label;

    public boolean isTerminal() {
        return this == RESOLVED_PAYOUT_AUTHORIZED
                || this == RESOLVED_REFUND_AUTHORIZED
                || this == REJECTED;
    }
}
