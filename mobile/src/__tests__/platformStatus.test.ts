import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PLATFORM_STATUS,
  extractPlatformErrorMessage,
  featureBlocked,
  parsePlatformStatus,
  shouldShowMaintenanceMobile,
} from '../utils/platformStatus.ts';

test('parsePlatformStatus (mobile) : valeurs sûres par défaut si donnée invalide', () => {
  assert.deepEqual(parsePlatformStatus(null), DEFAULT_PLATFORM_STATUS);
  assert.deepEqual(parsePlatformStatus(undefined), DEFAULT_PLATFORM_STATUS);
  assert.deepEqual(parsePlatformStatus('bad'), DEFAULT_PLATFORM_STATUS);
});

test('shouldShowMaintenanceMobile : vrai seulement si maintenance active et non ROLE_ADMIN', () => {
  const active = { ...DEFAULT_PLATFORM_STATUS, maintenanceMode: true };
  const inactive = { ...DEFAULT_PLATFORM_STATUS, maintenanceMode: false };

  assert.equal(shouldShowMaintenanceMobile(inactive, null), false);
  assert.equal(shouldShowMaintenanceMobile(active, null), true);
  assert.equal(shouldShowMaintenanceMobile(active, { role: 'ROLE_USER' }), true);
  assert.equal(shouldShowMaintenanceMobile(active, { role: 'ROLE_COLLABORATOR' }), true);
  assert.equal(shouldShowMaintenanceMobile(active, { role: 'ROLE_ADMIN' }), false);
});

test('featureBlocked (mobile) : détecte chaque fonctionnalité coupée', () => {
  const status = {
    ...DEFAULT_PLATFORM_STATUS,
    registrationEnabled: false,
    paymentEnabled: false,
    listingPublicationEnabled: true,
    messagingEnabled: false,
  };
  assert.equal(featureBlocked(status, 'REGISTRATION'), true);
  assert.equal(featureBlocked(status, 'PAYMENT'), true);
  assert.equal(featureBlocked(status, 'LISTING_PUBLICATION'), false);
  assert.equal(featureBlocked(status, 'MESSAGING'), true);
});

test('extractPlatformErrorMessage (mobile) : uniquement pour FEATURE_DISABLED et MAINTENANCE_MODE', () => {
  assert.equal(
    extractPlatformErrorMessage({
      response: { data: { message: 'Messagerie coupée', data: { code: 'FEATURE_DISABLED' } } },
    }),
    'Messagerie coupée'
  );
  assert.equal(
    extractPlatformErrorMessage({
      response: { data: { message: 'Maintenance', data: { code: 'MAINTENANCE_MODE' } } },
    }),
    'Maintenance'
  );
  assert.equal(
    extractPlatformErrorMessage({ response: { data: { message: 'Erreur brute' } } }),
    null
  );
});

test('US-57 parsePlatformStatus (mobile) : parse messageRetentionEnabled et messageRetentionDays', () => {
  const parsed = parsePlatformStatus({
    messageRetentionEnabled: true,
    messageRetentionDays: 60,
  });
  assert.equal(parsed.messageRetentionEnabled, true);
  assert.equal(parsed.messageRetentionDays, 60);

  const fallback = parsePlatformStatus({ messageRetentionDays: 2 });
  assert.equal(fallback.messageRetentionEnabled, false);
  assert.equal(fallback.messageRetentionDays, 90);
});

test('parsePlatformStatus (mobile) : parse contactMaskingBotEnabled et sellerPhoneUnlockFee', () => {
  const parsed = parsePlatformStatus({
    contactMaskingBotEnabled: false,
    sellerPhoneUnlockFee: 500,
  });
  assert.equal(parsed.contactMaskingBotEnabled, false);
  assert.equal(parsed.sellerPhoneUnlockFee, 500);

  const fallback = parsePlatformStatus({ sellerPhoneUnlockFee: 0 });
  assert.equal(fallback.contactMaskingBotEnabled, true);
  assert.equal(fallback.sellerPhoneUnlockFee, 500);
});

test('parsePlatformStatus (mobile) : parse registrationOtpEnabled avec fallback true', () => {
  const disabled = parsePlatformStatus({ registrationOtpEnabled: false });
  assert.equal(disabled.registrationOtpEnabled, false);

  const fallback = parsePlatformStatus({});
  assert.equal(fallback.registrationOtpEnabled, true);
});
