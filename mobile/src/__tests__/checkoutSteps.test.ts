import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHECKOUT_STEPS,
  nextCheckoutStep,
  prevCheckoutStep,
  validateCheckoutStep,
} from '../utils/checkoutSteps.ts';

test('checkoutSteps (mobile) : navigation suivant/retour', () => {
  assert.deepEqual(
    CHECKOUT_STEPS.map((s) => s.id),
    ['DELIVERY', 'PAYMENT', 'CONFIRMATION']
  );
  assert.equal(nextCheckoutStep('DELIVERY'), 'PAYMENT');
  assert.equal(nextCheckoutStep('PAYMENT'), 'CONFIRMATION');
  assert.equal(prevCheckoutStep('CONFIRMATION'), 'PAYMENT');
  assert.equal(prevCheckoutStep('PAYMENT'), 'DELIVERY');
});

test('validateCheckoutStep (mobile) : adresse requise seulement pour HOME_DELIVERY', () => {
  assert.equal(
    validateCheckoutStep('DELIVERY', {
      deliveryMode: 'HOME_DELIVERY',
      deliveryAddress: '',
      phoneNumber: '771234567',
    }),
    'Veuillez préciser votre adresse ou quartier de livraison.'
  );

  assert.equal(
    validateCheckoutStep('DELIVERY', {
      deliveryMode: 'DIRECT_HANDOVER',
      deliveryAddress: '',
      phoneNumber: '',
    }),
    null
  );

  assert.equal(
    validateCheckoutStep('PAYMENT', {
      deliveryMode: 'DIRECT_HANDOVER',
      deliveryAddress: '',
      phoneNumber: '   ',
    }),
    'Veuillez renseigner votre numéro Wave, Orange Money ou Free Money.'
  );

  assert.equal(
    validateCheckoutStep('CONFIRMATION', {
      deliveryMode: 'HOME_DELIVERY',
      deliveryAddress: 'Mermoz',
      phoneNumber: '771234567',
    }),
    null
  );
});
