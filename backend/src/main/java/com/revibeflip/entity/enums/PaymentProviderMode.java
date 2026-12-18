package com.revibeflip.entity.enums;

/**
 * Mode d'exécution du fournisseur de paiement/reversement.
 * Permet d'isoler le mode Wave Business manuel actuel d'une future intégration directe API Wave Business.
 */
public enum PaymentProviderMode {
    WAVE_MANUAL,
    PAYTECH_LEGACY,
    WAVE_API
}
