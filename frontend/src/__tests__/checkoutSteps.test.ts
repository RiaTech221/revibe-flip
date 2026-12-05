import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHECKOUT_STEPS,
  nextCheckoutStep,
  prevCheckoutStep,
  validateCheckoutStep,
} from '../utils/checkoutSteps.ts';

test('checkoutSteps : navigation suivant/retour bornée sans perte de données', () => {
  assert.deepEqual(
    CHECKOUT_STEPS.map((s) => s.id),
    ['DELIVERY', 'PAYMENT', 'CONFIRMATION']
  );

  assert.equal(nextCheckoutStep('DELIVERY'), 'PAYMENT');
  assert.equal(nextCheckoutStep('PAYMENT'), 'CONFIRMATION');
  assert.equal(nextCheckoutStep('CONFIRMATION'), 'CONFIRMATION');

  assert.equal(prevCheckoutStep('CONFIRMATION'), 'PAYMENT');
  assert.equal(prevCheckoutStep('PAYMENT'), 'DELIVERY');
  assert.equal(prevCheckoutStep('DELIVERY'), 'DELIVERY');
});

test('validateCheckoutStep : applique exactement les règles de CheckoutPage', () => {
  const baseValid = {
    deliveryMode: 'HOME_DELIVERY' as const,
    clientName: 'Aminata Diop',
    deliveryPhone: '771234567',
    deliveryCity: 'Dakar',
    deliveryAddress: 'Mermoz Pyrotechnie',
    paymentPhone: '771234567',
  };

  assert.equal(validateCheckoutStep('DELIVERY', baseValid), null);
  assert.equal(
    validateCheckoutStep('DELIVERY', { ...baseValid, clientName: '   ' }),
    'Veuillez saisir le nom complet du destinataire.'
  );
  assert.equal(
    validateCheckoutStep('DELIVERY', { ...baseValid, deliveryPhone: '' }),
    'Veuillez saisir le numéro de téléphone pour le livreur.'
  );
  assert.equal(
    validateCheckoutStep('DELIVERY', { ...baseValid, deliveryAddress: '' }),
    'Veuillez renseigner la ville et l’adresse complète de livraison.'
  );
  assert.equal(
    validateCheckoutStep('DELIVERY', {
      ...baseValid,
      deliveryMode: 'DIRECT_HANDOVER',
      deliveryCity: '',
      deliveryAddress: '',
    }),
    null
  );

  assert.equal(validateCheckoutStep('PAYMENT', baseValid), null);
  assert.equal(
    validateCheckoutStep('PAYMENT', { ...baseValid, paymentPhone: '', deliveryPhone: '' }),
    'Veuillez saisir votre numéro Mobile Money pour le paiement.'
  );
  assert.equal(
    validateCheckoutStep('PAYMENT', { ...baseValid, paymentPhone: '', deliveryPhone: '771234567' }),
    null
  );

  assert.equal(validateCheckoutStep('CONFIRMATION', baseValid), null);
  assert.equal(
    validateCheckoutStep('CONFIRMATION', { ...baseValid, clientName: '' }),
    'Veuillez saisir le nom complet du destinataire.'
  );
});
