import test from 'node:test';
import assert from 'node:assert/strict';
import { deliverySteps } from '../utils/deliverySteps.ts';

test('deliverySteps HOME_DELIVERY : 5 statuts avec libellés exacts et index courant', () => {
  const expectedLabels = [
    'En attente de prise en charge',
    'Pris en charge',
    'En acheminement',
    'En cours de livraison',
    'Livré',
  ];

  const cases: Array<[string, number]> = [
    ['PENDING', 0],
    ['PICKED_UP', 1],
    ['DISPATCHED', 1],
    ['IN_TRANSIT', 2],
    ['OUT_FOR_DELIVERY', 3],
    ['DELIVERED', 4],
  ];

  for (const [status, expectedIndex] of cases) {
    const res = deliverySteps(status, 'HOME_DELIVERY', 'PAID_ESCROW_LOCKED');
    assert.deepEqual(
      res.steps.map((s) => s.label),
      expectedLabels
    );
    assert.equal(res.currentIndex, expectedIndex, `Index attendu pour ${status}`);
    assert.equal(res.isCancelled, false);
  }
});

test('deliverySteps HOME_DELIVERY : CANCELLED, EXPIRED et valeurs inconnues/absentes', () => {
  const cancelled = deliverySteps('CANCELLED', 'HOME_DELIVERY', 'CANCELLED');
  assert.equal(cancelled.isCancelled, true);

  const expiredOrder = deliverySteps('PENDING', 'HOME_DELIVERY', 'EXPIRED');
  assert.equal(expiredOrder.isCancelled, true);

  const missing = deliverySteps(undefined, 'HOME_DELIVERY', 'PAID_ESCROW_LOCKED');
  assert.equal(missing.currentIndex, 0);
  assert.equal(missing.isCancelled, false);

  const unknown = deliverySteps('STATUT_INCONNU', 'HOME_DELIVERY', 'PAID_ESCROW_LOCKED');
  assert.equal(unknown.currentIndex, 0);
  assert.equal(unknown.isCancelled, false);
});

test('deliverySteps DIRECT_HANDOVER : 3 étapes déduites du statut commande', () => {
  const expectedLabels = [
    'Paiement sécurisé',
    'Remise convenue avec le vendeur',
    'Réception confirmée',
  ];

  const pending = deliverySteps('PENDING', 'DIRECT_HANDOVER', 'PENDING_PAYMENT');
  assert.deepEqual(pending.steps.map((s) => s.label), expectedLabels);
  assert.equal(pending.currentIndex, 0);
  assert.equal(pending.isCancelled, false);

  const paid = deliverySteps('PICKED_UP', 'DIRECT_HANDOVER', 'PAID_ESCROW_LOCKED');
  assert.equal(paid.currentIndex, 1);
  assert.equal(paid.isCancelled, false);

  const delivered = deliverySteps('DELIVERED', 'DIRECT_HANDOVER', 'DELIVERED');
  assert.equal(delivered.currentIndex, 1);

  const completed = deliverySteps('DELIVERED', 'DIRECT_HANDOVER', 'COMPLETED');
  assert.equal(completed.currentIndex, 2);
  assert.equal(completed.isCancelled, false);

  const cancelled = deliverySteps('PENDING', 'DIRECT_HANDOVER', 'CANCELLED');
  assert.equal(cancelled.isCancelled, true);
});
