package com.revibeflip.exception;

import com.revibeflip.entity.enums.PlatformFeature;

/**
 * Exception levée lorsqu'une fonctionnalité est volontairement coupée par interrupteur (US-46).
 */
public class FeatureDisabledException extends RuntimeException {

    private final PlatformFeature feature;

    public FeatureDisabledException(PlatformFeature feature) {
        super(feature.getDisabledMessage());
        this.feature = feature;
    }

    public PlatformFeature getFeature() {
        return feature;
    }
}
