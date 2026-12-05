import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateOrderAmounts,
  amountsFromOrder,
} from '../utils/orderAmounts.ts';

test('estimateOrderAmounts : livraison à domicile et remise en main propre', () => {
  const home = estimateOrderAmounts(25000, 'HOME_DELIVERY');
  assert.deepEqual(home, {
    itemPrice: 25000,
    validationFee: 250,
    deliveryFee: 2000,
    totalAmount: 27250,
  });

  const direct = estimateOrderAmounts(25000, 'DIRECT_HANDOVER');
  assert.deepEqual(direct, {
    itemPrice: 25000,
    validationFee: 250,
    deliveryFee: 0,
    totalAmount: 25250,
  });
});

test('estimateOrderAmounts : arrondis Math.round(prix * 0.01) et prix 0', () => {
  assert.deepEqual(estimateOrderAmounts(149, 'DIRECT_HANDOVER'), {
    itemPrice: 149,
    validationFee: 1,
    deliveryFee: 0,
    totalAmount: 150,
  });

  assert.deepEqual(estimateOrderAmounts(150, 'DIRECT_HANDOVER'), {
    itemPrice: 150,
    validationFee: 2,
    deliveryFee: 0,
    totalAmount: 152,
  });

  assert.deepEqual(estimateOrderAmounts(0, 'HOME_DELIVERY'), {
    itemPrice: 0,
    validationFee: 0,
    deliveryFee: 2000,
    totalAmount: 2000,
  });

  assert.deepEqual(estimateOrderAmounts(0, 'DIRECT_HANDOVER'), {
    itemPrice: 0,
    validationFee: 0,
    deliveryFee: 0,
    totalAmount: 0,
  });
});

test('amountsFromOrder : lit exactement les valeurs serveur sans recalcul', () => {
  const amounts = amountsFromOrder({
    itemPrice: 15000,
    validationFee: 150,
    deliveryFee: 2000,
    totalAmount: 17150,
  });
  assert.deepEqual(amounts, {
    itemPrice: 15000,
    validationFee: 150,
    deliveryFee: 2000,
    totalAmount: 17150,
  });
});
