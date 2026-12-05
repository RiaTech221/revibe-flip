import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedPayTechUrl } from '../utils/payTechUrl.ts';

test('isAllowedPayTechUrl : accepte uniquement https sur paytech.sn ou *.paytech.sn', () => {
  assert.equal(isAllowedPayTechUrl('https://paytech.sn/payment/checkout/abc123'), true);
  assert.equal(isAllowedPayTechUrl('https://www.paytech.sn/payment/checkout/abc123'), true);
  assert.equal(isAllowedPayTechUrl('https://checkout.paytech.sn/pay'), true);
  assert.equal(isAllowedPayTechUrl('HTTPS://PAYTECH.SN/payment/checkout/XYZ'), true);
});

test('isAllowedPayTechUrl : rejette protocoles non https, hôtes usurpés et chaînes vides', () => {
  assert.equal(isAllowedPayTechUrl('http://paytech.sn/payment/checkout/abc'), false);
  assert.equal(isAllowedPayTechUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedPayTechUrl('https://paytech.sn.evil.com/pay'), false);
  assert.equal(isAllowedPayTechUrl('https://evilpaytech.sn/pay'), false);
  assert.equal(isAllowedPayTechUrl('https://paytech.sn@evil.com/pay'), false);
  assert.equal(isAllowedPayTechUrl(''), false);
  assert.equal(isAllowedPayTechUrl(null), false);
  assert.equal(isAllowedPayTechUrl(undefined), false);
  assert.equal(isAllowedPayTechUrl('not-a-url'), false);
});
