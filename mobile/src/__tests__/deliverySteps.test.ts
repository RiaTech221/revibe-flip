import test from 'node:test';
import assert from 'node:assert/strict';
import { deliverySteps } from '../utils/deliverySteps.ts';

test('deliverySteps (mobile) HOME_DELIVERY : 5 statuts, DISPATCHED et fallback', () => {
  const expectedLabels = [
    'En attente de prise en charge',
    'Pris en charge',
    'En acheminement',
    'En cours de livraison',
    'Livré',
  ];

  assert.deepEqual(
    deliverySteps('PENDING', 'HOME_DELIVERY', 'PAID_ESCROW_LOCKED').steps.map((s) => s.label),
    expectedLabels
  );
  assert.equal(deliverySteps('PENDING', 'HOME_DELIVERY', 'PAID_ESCROW_LOCKED').currentIndex, 0);
  assert.equal(deliverySteps('PICKED_UP', 'HOME_DELIVERY', 'PAID_ESCROW_LOCKED').currentIndex, 1);
  assert.equal(deliverySteps('DISPATCHED', 'HOME_DELIVERY', 'PAID_ESCROW_LOCKED').currentIndex, 1);
  assert.equal(deliverySteps('IN_TRANSIT', 'HOME_DELIVERY', 'SHIPPED').currentIndex, 2);
  assert.equal(deliverySteps('OUT_FOR_DELIVERY', 'HOME_DELIVERY', 'SHIPPED').currentIndex, 3);
  assert.equal(deliverySteps('DELIVERED', 'HOME_DELIVERY', 'DELIVERED').currentIndex, 4);

  assert.equal(deliverySteps('CANCELLED', 'HOME_DELIVERY', 'CANCELLED').isCancelled, true);
  assert.equal(deliverySteps(null, 'HOME_DELIVERY', 'PAID_ESCROW_LOCKED').currentIndex, 0);
  assert.equal(deliverySteps('UNKNOWN', 'HOME_DELIVERY', 'PAID_ESCROW_LOCKED').currentIndex, 0);
});

test('deliverySteps (mobile) DIRECT_HANDOVER : 3 étapes déduites du statut commande', () => {
  const expectedLabels = [
    'Paiement sécurisé',
    'Remise convenue avec le vendeur',
    'Réception confirmée',
  ];

  const pending = deliverySteps('PENDING', 'DIRECT_HANDOVER', 'AWAITING_PAYMENT');
  assert.deepEqual(pending.steps.map((s) => s.label), expectedLabels);
  assert.equal(pending.currentIndex, 0);

  assert.equal(deliverySteps('PICKED_UP', 'DIRECT_HANDOVER', 'PAID_ESCROW_LOCKED').currentIndex, 1);
  assert.equal(deliverySteps('DELIVERED', 'DIRECT_HANDOVER', 'COMPLETED').currentIndex, 2);
  assert.equal(deliverySteps('PENDING', 'DIRECT_HANDOVER', 'EXPIRED').isCancelled, true);
});
