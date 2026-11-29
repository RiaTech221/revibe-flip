import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChatParamsFromOffer,
  canMarkOrderReadyForPickup,
  computeSellerSalesSummary,
  getOfferDisplayAmount,
  getOfferRemainingHours,
  getOfferStatusMeta,
  getSellerOrderStatusMeta,
  isOfferPending,
} from '../utils/sellerHelpers.ts';

test('getOfferStatusMeta et isOfferPending reflètent fidèlement les statuts SellerOffersTab', () => {
  assert.equal(getOfferStatusMeta({ status: 'OFFER_SENT', isExpired: false }).label, 'En attente');
  assert.equal(isOfferPending({ status: 'OFFER_SENT', isExpired: false }), true);

  assert.equal(getOfferStatusMeta({ status: 'OFFER_SENT', isExpired: true }).label, 'Expirée');
  assert.equal(isOfferPending({ status: 'OFFER_SENT', isExpired: true }), false);

  assert.equal(getOfferStatusMeta({ status: 'OFFER_ACCEPTED' }).label, 'Acceptée');
  assert.equal(getOfferStatusMeta({ status: 'OFFER_DECLINED' }).label, 'Refusée');
  assert.equal(getOfferStatusMeta({ status: 'OFFER_CANCELLED' }).label, 'Annulée');
  assert.equal(getOfferStatusMeta({ status: 'PAID_ESCROW' }).label, 'Payée (Séquestre)');
});

test('getOfferDisplayAmount et getOfferRemainingHours calculent les montants et durées', () => {
  assert.equal(getOfferDisplayAmount({ agreedPrice: 18500 }), 18500);
  assert.equal(getOfferDisplayAmount({ agreedPrice: undefined as any, offeredPrice: 12000 }), 12000);
  assert.equal(getOfferRemainingHours({ secondsRemaining: 7500 }), 2);
  assert.equal(getOfferRemainingHours({ secondsRemaining: -100 }), 0);
});

test('buildChatParamsFromOffer construit les paramètres pour ouvrir la discussion liée', () => {
  assert.deepEqual(
    buildChatParamsFromOffer({ conversationId: 55, productId: 12, sellerId: 8 }, 99),
    { conversationId: 55, productId: 12, sellerId: 8 }
  );
  assert.deepEqual(
    buildChatParamsFromOffer({ conversationId: 77, productId: 15 }, 99),
    { conversationId: 77, productId: 15, sellerId: 99 }
  );
});

test('getSellerOrderStatusMeta et canMarkOrderReadyForPickup alignés sur SellerOrdersTab', () => {
  assert.equal(getSellerOrderStatusMeta('PAID_ESCROW_LOCKED').label, 'PAYÉ SOUS SÉQUESTRE');
  assert.equal(getSellerOrderStatusMeta('COMPLETED').label, 'TERMINÉE');
  assert.equal(getSellerOrderStatusMeta('CANCELLED').label, 'ANNULÉE');

  assert.equal(canMarkOrderReadyForPickup({ status: 'PAID_ESCROW_LOCKED', deliveryStatus: undefined }), true);
  assert.equal(canMarkOrderReadyForPickup({ status: 'PAID_ESCROW_LOCKED', deliveryStatus: 'PENDING' }), true);
  assert.equal(canMarkOrderReadyForPickup({ status: 'PAID_ESCROW_LOCKED', deliveryStatus: 'IN_TRANSIT' }), false);
  assert.equal(canMarkOrderReadyForPickup({ status: 'COMPLETED', deliveryStatus: 'DELIVERED' }), false);
});

test('computeSellerSalesSummary agrège ventes, commandes actives et payout net', () => {
  const summary = computeSellerSalesSummary([
    { status: 'PAID_ESCROW_LOCKED', sellerPayout: 20000 },
    { status: 'IN_TRANSIT', sellerPayout: 15000 },
    { status: 'COMPLETED', sellerPayout: 30000 },
    { status: 'CANCELLED', sellerPayout: 10000 },
  ]);

  assert.deepEqual(summary, {
    totalOrders: 4,
    activeEscrowCount: 2,
    completedCount: 1,
    totalNetPayout: 65000,
  });
});
