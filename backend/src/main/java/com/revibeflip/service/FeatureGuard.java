package com.revibeflip.service;

import com.revibeflip.entity.enums.PlatformFeature;
import com.revibeflip.exception.FeatureDisabledException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Garde centrale vérifiant côté serveur si une fonctionnalité est activée (US-46).
 * Lève {@link FeatureDisabledException} (HTTP 503 FEATURE_DISABLED) lorsque l'interrupteur est coupé.
 */
@Component
@RequiredArgsConstructor
public class FeatureGuard {

    private final PlatformStatusService platformStatusService;

    public void assertEnabled(PlatformFeature feature) {
        if (!platformStatusService.isFeatureEnabled(feature)) {
            throw new FeatureDisabledException(feature);
        }
    }
}
