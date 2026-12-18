import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedWavePaymentUrl,
  normalizeWaveMerchantPhone,
} from '../utils/deepLink.ts';
import { classifyNotification } from '../utils/notificationHelpers.ts';

test('isAllowedWavePaymentUrl (mobile) accepte HTTPS valide et rejette schémas dangereux', () => {
  assert.equal(isAllowedWavePaymentUrl('https://pay.wave.com/m/M_sn_12345/c/sn/?amount=15000'), true);
  assert.equal(isAllowedWavePaymentUrl('http://pay.wave.com/m/M_sn_12345/c/sn/'), false);
  assert.equal(isAllowedWavePaymentUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedWavePaymentUrl('https://user:pass@pay.wave.com/m/123'), false);
  assert.equal(isAllowedWavePaymentUrl(undefined), false);
});

test('normalizeWaveMerchantPhone (mobile) masque l ancien numero factice', () => {
  assert.equal(normalizeWaveMerchantPhone('+221 77 000 00 00'), '');
  assert.equal(normalizeWaveMerchantPhone('  '), '');
  assert.equal(normalizeWaveMerchantPhone('+221 77 333 55 77'), '+221 77 333 55 77');
});

test('classifyNotification (mobile) classe les notifications finance Wave dans orders', () => {
  assert.equal(classifyNotification({ type: 'DISPUTE_OPENED', link: '/orders/42' }), 'orders');
  assert.equal(classifyNotification({ type: 'REFUND_COMPLETED', link: '/orders/42' }), 'orders');
  assert.equal(classifyNotification({ type: 'PAYOUT_COMPLETED', link: '/orders/42' }), 'orders');
  assert.equal(classifyNotification({ type: 'RECONCILIATION_ANOMALY', link: '/finance?tab=reconciliation' }), 'orders');
});
