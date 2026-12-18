package com.revibeflip.entity.enums;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

/**
 * Décisions et événements historisés sur un litige.
 */
@Getter
@RequiredArgsConstructor
public enum DisputeDecisionType {
    OPENED("Litige ouvert par l'acheteur"),
    BUYER_INFO_SUBMITTED("Informations fournies par l'acheteur"),
    AUTHORIZE_PAYOUT("Autoriser le reversement au vendeur"),
    REQUEST_INFO("Demander des informations supplémentaires"),
    AUTHORIZE_REFUND("Autoriser un remboursement à l'acheteur"),
    REJECT_CLAIM("Rejeter la réclamation avec justification");

    private final String label;
}
