package com.revibeflip.entity.enums;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

/**
 * Motifs de litige sur une commande côté acheteur.
 */
@Getter
@RequiredArgsConstructor
public enum DisputeReason {
    NOT_RECEIVED("Produit non reçu"),
    DAMAGED("Produit endommagé"),
    NOT_AS_DESCRIBED("Produit différent de la description"),
    INCOMPLETE("Produit incomplet"),
    OTHER("Autre problème");

    private final String label;
}
