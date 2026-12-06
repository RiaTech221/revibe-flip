package com.revibeflip.entity.enums;

/**
 * Fonctionnalités de la plateforme contrôlables dynamiquement par interrupteur (US-46).
 */
public enum PlatformFeature {
    REGISTRATION("Les inscriptions sont temporairement indisponibles. Veuillez réessayer plus tard."),
    PAYMENT("Les paiements et créations de commande sont temporairement indisponibles. Veuillez réessayer plus tard."),
    LISTING_PUBLICATION("La publication de nouvelles annonces est temporairement indisponible. Vous pouvez enregistrer un brouillon."),
    MESSAGING("L'envoi de messages et la création de nouvelles discussions sont temporairement indisponibles.");

    private final String disabledMessage;

    PlatformFeature(String disabledMessage) {
        this.disabledMessage = disabledMessage;
    }

    public String getDisabledMessage() {
        return disabledMessage;
    }
}
