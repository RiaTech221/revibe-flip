package com.revibeflip.entity.enums;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

/**
 * Statut du traitement d'un remboursement manuel Wave Business.
 */
@Getter
@RequiredArgsConstructor
public enum RefundStatus {
    AUTHORIZED("Autorisé par l'administrateur"),
    PREPARED("Préparé par le gestionnaire"),
    COMPLETED("Remboursé"),
    CANCELLED("Annulé");

    private final String label;
}
