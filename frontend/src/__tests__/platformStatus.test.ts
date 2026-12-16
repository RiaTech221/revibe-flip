import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PLATFORM_STATUS,
  extractPlatformErrorMessage,
  featureBlocked,
  needsRetentionConfirmation,
  parsePlatformStatus,
  shouldShowMaintenance,
} from '../utils/platformStatus.ts';

test('parsePlatformStatus : renvoie des valeurs sûres (tout disponible) si la donnée est invalide', () => {
  assert.deepEqual(parsePlatformStatus(null), DEFAULT_PLATFORM_STATUS);
  assert.deepEqual(parsePlatformStatus(undefined), DEFAULT_PLATFORM_STATUS);
  assert.deepEqual(parsePlatformStatus('invalide'), DEFAULT_PLATFORM_STATUS);
  assert.deepEqual(parsePlatformStatus({}), DEFAULT_PLATFORM_STATUS);
});

test('parsePlatformStatus : parse correctement un statut valide et ignore les types inattendus', () => {
  const parsed = parsePlatformStatus({
    maintenanceMode: true,
    maintenanceMessage: 'Maintenance en cours',
    registrationEnabled: false,
    paymentEnabled: false,
    listingPublicationEnabled: true,
    messagingEnabled: false,
  });
  assert.equal(parsed.maintenanceMode, true);
  assert.equal(parsed.maintenanceMessage, 'Maintenance en cours');
  assert.equal(parsed.registrationEnabled, false);
  assert.equal(parsed.paymentEnabled, false);
  assert.equal(parsed.listingPublicationEnabled, true);
  assert.equal(parsed.messagingEnabled, false);
});

test('shouldShowMaintenance : vrai seulement si maintenance active, non ROLE_ADMIN, et hors /login et /admin', () => {
  const active = { ...DEFAULT_PLATFORM_STATUS, maintenanceMode: true };
  const inactive = { ...DEFAULT_PLATFORM_STATUS, maintenanceMode: false };

  assert.equal(shouldShowMaintenance(inactive, null, '/'), false);
  assert.equal(shouldShowMaintenance(active, null, '/'), true);
  assert.equal(shouldShowMaintenance(active, { role: 'ROLE_USER' }, '/catalog'), true);
  assert.equal(shouldShowMaintenance(active, { role: 'ROLE_COLLABORATOR' }, '/catalog'), true);
  assert.equal(shouldShowMaintenance(active, { role: 'ROLE_ADMIN' }, '/catalog'), false);
  assert.equal(shouldShowMaintenance(active, null, '/login'), false);
  assert.equal(shouldShowMaintenance(active, null, '/login/'), false);
  assert.equal(shouldShowMaintenance(active, null, '/admin'), false);
  assert.equal(shouldShowMaintenance(active, { role: 'ROLE_USER' }, '/admin/settings'), false);
});

test('featureBlocked : détecte exactement chaque fonctionnalité coupée', () => {
  const status = {
    ...DEFAULT_PLATFORM_STATUS,
    registrationEnabled: false,
    paymentEnabled: true,
    listingPublicationEnabled: false,
    messagingEnabled: true,
  };
  assert.equal(featureBlocked(status, 'REGISTRATION'), true);
  assert.equal(featureBlocked(status, 'PAYMENT'), false);
  assert.equal(featureBlocked(status, 'LISTING_PUBLICATION'), true);
  assert.equal(featureBlocked(status, 'MESSAGING'), false);
});

test('extractPlatformErrorMessage : renvoie le message serveur uniquement pour FEATURE_DISABLED et MAINTENANCE_MODE', () => {
  assert.equal(
    extractPlatformErrorMessage({
      response: { data: { message: 'Paiements coupés', data: { code: 'FEATURE_DISABLED' } } },
    }),
    'Paiements coupés'
  );
  assert.equal(
    extractPlatformErrorMessage({
      response: { data: { message: 'Plateforme en maintenance', data: { code: 'MAINTENANCE_MODE' } } },
    }),
    'Plateforme en maintenance'
  );
  assert.equal(
    extractPlatformErrorMessage({
      response: { data: { message: 'Erreur interne SQL brute', data: { code: 'OTHER' } } },
    }),
    null
  );
  assert.equal(extractPlatformErrorMessage({ response: { data: { message: 'Erreur brute' } } }), null);
});

test('US-57 parsePlatformStatus : parse messageRetentionEnabled et messageRetentionDays avec fallback sûr', () => {
  const parsed = parsePlatformStatus({
    messageRetentionEnabled: true,
    messageRetentionDays: 60,
  });
  assert.equal(parsed.messageRetentionEnabled, true);
  assert.equal(parsed.messageRetentionDays, 60);

  const invalidDays = parsePlatformStatus({
    messageRetentionEnabled: true,
    messageRetentionDays: 2,
  });
  assert.equal(invalidDays.messageRetentionDays, 90);
});

test('parsePlatformStatus : parse contactMaskingBotEnabled et sellerPhoneUnlockFee', () => {
  const parsed = parsePlatformStatus({
    contactMaskingBotEnabled: false,
    sellerPhoneUnlockFee: 750,
  });
  assert.equal(parsed.contactMaskingBotEnabled, false);
  assert.equal(parsed.sellerPhoneUnlockFee, 750);

  const fallback = parsePlatformStatus({ sellerPhoneUnlockFee: -10 });
  assert.equal(fallback.contactMaskingBotEnabled, true);
  assert.equal(fallback.sellerPhoneUnlockFee, 500);
});

test('parsePlatformStatus : parse registrationOtpEnabled avec fallback true', () => {
  const disabled = parsePlatformStatus({ registrationOtpEnabled: false });
  assert.equal(disabled.registrationOtpEnabled, false);

  const fallback = parsePlatformStatus({});
  assert.equal(fallback.registrationOtpEnabled, true);
});

test('US-57 needsRetentionConfirmation : vrai à l activation ou à la réduction de durée', () => {
  assert.equal(needsRetentionConfirmation(false, 90, true, 90), true);
  assert.equal(needsRetentionConfirmation(true, 90, true, 60), true);
  assert.equal(needsRetentionConfirmation(true, 60, true, 90), false);
  assert.equal(needsRetentionConfirmation(true, 60, false, 60), false);
});
