import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SELLER_LISTING_FILTERS,
  buildChatParamsFromOffer,
  canMarkOrderReadyForPickup,
  canToggleProductStatus,
  computeSellerSalesSummary,
  extractApiError,
  filterSellerProducts,
  getNextProductToggleStatus,
  getOfferDisplayAmount,
  getOfferRemainingHours,
  getOfferStatusMeta,
  getProductStatusLabel,
  getSellerOrderStatusMeta,
  hasActiveOrderForProduct,
  isOfferPending,
} from '../utils/sellerHelpers.ts';
import {
  MAX_UPLOAD_IMAGE_BYTES,
  getImageExtensionFromMime,
  validateImageAssetForUpload,
} from '../utils/uploadHelpers.ts';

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

test('filterSellerProducts et actions Masquer/Activer alignées sur SellerListingsTab', () => {
  const sampleProducts: any[] = [
    { id: 1, title: 'Robe Wax', brand: 'Dakar', status: 'ACTIVE', price: 20000, condition: 'VERY_GOOD', description: '' },
    { id: 2, title: 'Veste Jean', brand: 'Zara', status: 'INACTIVE', price: 15000, condition: 'GOOD', description: '' },
    { id: 3, title: 'Bazin Brodé', status: 'DRAFT', price: 35000, condition: 'NEW_WITH_TAG', description: '' },
    { id: 4, title: 'Sneakers', brand: 'Nike', status: 'SOLD', price: 40000, condition: 'GOOD', description: '' },
    { id: 5, title: 'Sac Cuir', status: 'RESERVED', price: 25000, condition: 'VERY_GOOD', description: '' },
  ];

  assert.equal(SELLER_LISTING_FILTERS.length, 5);
  assert.equal(filterSellerProducts(sampleProducts, 'ALL').length, 5);
  assert.deepEqual(filterSellerProducts(sampleProducts, 'ACTIVE').map((p) => p.id), [1]);
  assert.deepEqual(filterSellerProducts(sampleProducts, 'INACTIVE').map((p) => p.id), [2]);
  assert.deepEqual(filterSellerProducts(sampleProducts, 'DRAFT').map((p) => p.id), [3]);
  assert.deepEqual(filterSellerProducts(sampleProducts, 'SOLD').map((p) => p.id), [4]);
  assert.deepEqual(filterSellerProducts(sampleProducts, 'ALL', 'nike').map((p) => p.id), [4]);

  assert.equal(canToggleProductStatus({ status: 'ACTIVE' }), true);
  assert.equal(canToggleProductStatus({ status: 'INACTIVE' }), true);
  assert.equal(canToggleProductStatus({ status: 'DRAFT' }), true);
  assert.equal(canToggleProductStatus({ status: 'SOLD' }), false);
  assert.equal(canToggleProductStatus({ status: 'RESERVED' }), false);

  assert.equal(getNextProductToggleStatus('ACTIVE'), 'INACTIVE');
  assert.equal(getNextProductToggleStatus('INACTIVE'), 'ACTIVE');
  assert.equal(getProductStatusLabel('ACTIVE'), 'En vente');
  assert.equal(getProductStatusLabel('INACTIVE'), 'Masquée');
  assert.equal(getProductStatusLabel('RESERVED'), 'Réservé');
});

test('uploadHelpers valide les formats/tailles et déduit les extensions', () => {
  assert.equal(getImageExtensionFromMime('image/png'), 'png');
  assert.equal(getImageExtensionFromMime('image/webp'), 'webp');
  assert.equal(getImageExtensionFromMime('image/jpeg'), 'jpg');
  assert.equal(getImageExtensionFromMime(undefined), 'jpg');

  assert.equal(validateImageAssetForUpload({ mimeType: 'image/jpeg', fileSize: 1024 }), null);
  assert.equal(validateImageAssetForUpload({ mimeType: 'image/png', fileSize: MAX_UPLOAD_IMAGE_BYTES }), null);
  assert.match(
    validateImageAssetForUpload({ mimeType: 'image/gif', fileSize: 1024 }) || '',
    /Format non pris en charge/
  );
  assert.match(
    validateImageAssetForUpload({ mimeType: 'image/jpeg', fileSize: MAX_UPLOAD_IMAGE_BYTES + 1 }) || '',
    /5 Mo maximum/
  );
});

test('extractApiError priorise les erreurs de validation, puis le message API, puis le fallback', () => {
  assert.equal(
    extractApiError(
      { response: { data: { message: 'Erreur de validation', data: { title: 'Titre requis', price: 'Prix invalide' } } } },
      'Fallback'
    ),
    'Titre requis\nPrix invalide'
  );
  assert.equal(
    extractApiError(
      { response: { data: { message: "Impossible de modifier le statut d'une annonce ayant une commande en cours." } } },
      'Fallback'
    ),
    "Impossible de modifier le statut d'une annonce ayant une commande en cours."
  );
  assert.equal(extractApiError({ message: 'Network Error' }, 'Fallback'), 'Network Error');
  assert.equal(extractApiError(null, 'Fallback'), 'Fallback');
});

test('hasActiveOrderForProduct détecte les annonces verrouillées par une commande active', () => {
  const orders = [
    { status: 'PENDING_PAYMENT', product: { id: 10 } },
    { status: 'PAID_ESCROW_LOCKED', product: { id: 12 } },
    { status: 'COMPLETED', product: { id: 14 } },
    { status: 'CANCELLED', product: { id: 16 } },
  ];

  assert.equal(hasActiveOrderForProduct(10, orders), true);
  assert.equal(hasActiveOrderForProduct(12, orders), true);
  assert.equal(hasActiveOrderForProduct(14, orders), false);
  assert.equal(hasActiveOrderForProduct(16, orders), false);
  assert.equal(hasActiveOrderForProduct(99, orders), false);
});
