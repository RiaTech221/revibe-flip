import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateOrderAmounts,
  amountsFromOrder,
  shouldShowSellerBreakdown,
} from '../utils/orderAmounts.ts';

test('estimateOrderAmounts (mobile) : deux modes, arrondis et prix 0', () => {
  assert.deepEqual(estimateOrderAmounts(20000, 'HOME_DELIVERY'), {
    itemPrice: 20000,
    validationFee: 200,
    deliveryFee: 2000,
    totalAmount: 22200,
  });

  assert.deepEqual(estimateOrderAmounts(20000, 'DIRECT_HANDOVER'), {
    itemPrice: 20000,
    validationFee: 200,
    deliveryFee: 0,
    totalAmount: 20200,
  });

  assert.deepEqual(estimateOrderAmounts(150, 'DIRECT_HANDOVER'), {
    itemPrice: 150,
    validationFee: 2,
    deliveryFee: 0,
    totalAmount: 152,
  });

  assert.deepEqual(estimateOrderAmounts(0, 'DIRECT_HANDOVER'), {
    itemPrice: 0,
    validationFee: 0,
    deliveryFee: 0,
    totalAmount: 0,
  });
});

test('amountsFromOrder (mobile) : lit les valeurs serveur', () => {
  assert.deepEqual(
    amountsFromOrder({
      itemPrice: 30000,
      validationFee: 300,
      deliveryFee: 0,
      totalAmount: 30300,
    }),
    {
      itemPrice: 30000,
      validationFee: 300,
      deliveryFee: 0,
      totalAmount: 30300,
    }
  );
});

test('shouldShowSellerBreakdown : visible uniquement pour le vendeur de la commande', () => {
  const order = { buyer: { id: 10 }, seller: { id: 20 } };
  assert.equal(shouldShowSellerBreakdown(order, 20), true);
  assert.equal(shouldShowSellerBreakdown(order, 10), false);
  assert.equal(shouldShowSellerBreakdown(order, null), false);
  assert.equal(shouldShowSellerBreakdown(order, undefined), false);
  assert.equal(shouldShowSellerBreakdown({}, 20), false);
});
