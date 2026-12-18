import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedWavePaymentUrl,
  normalizeWaveMerchantPhone,
} from '../utils/wavePaymentUrl.ts';

test('isAllowedWavePaymentUrl accepte uniquement les liens HTTPS valides sans identifiants', () => {
  assert.equal(isAllowedWavePaymentUrl('https://pay.wave.com/m/M_sn_abc123/c/sn/?amount=25000'), true);
  assert.equal(isAllowedWavePaymentUrl('https://wave.com/pay/demo'), true);

  assert.equal(isAllowedWavePaymentUrl('http://pay.wave.com/m/123'), false);
  assert.equal(isAllowedWavePaymentUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedWavePaymentUrl('https://user:pass@pay.wave.com/m/123'), false);
  assert.equal(isAllowedWavePaymentUrl(''), false);
  assert.equal(isAllowedWavePaymentUrl(null), false);
});

test('normalizeWaveMerchantPhone masque l ancien numero factice et conserve les numeros reels', () => {
  assert.equal(normalizeWaveMerchantPhone('+221 77 000 00 00'), '');
  assert.equal(normalizeWaveMerchantPhone('  +221 77 000 00 00  '), '');
  assert.equal(normalizeWaveMerchantPhone(''), '');
  assert.equal(normalizeWaveMerchantPhone(null), '');
  assert.equal(normalizeWaveMerchantPhone(' +221 77 123 45 67 '), '+221 77 123 45 67');
});
