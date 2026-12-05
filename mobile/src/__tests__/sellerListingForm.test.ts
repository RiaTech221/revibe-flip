import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PUBLISH_STEPS,
  nextPublishStep,
  prevPublishStep,
  validateListingStep,
  extractListingServerErrors,
  estimateSellerPayout,
} from '../utils/sellerListingForm.ts';

test('PUBLISH_STEPS (mobile) : navigation 4 étapes', () => {
  assert.deepEqual(
    PUBLISH_STEPS.map((s) => s.id),
    ['PHOTOS', 'INFO', 'PRICE', 'PREVIEW']
  );
  assert.equal(nextPublishStep('PHOTOS'), 'INFO');
  assert.equal(nextPublishStep('PRICE'), 'PREVIEW');
  assert.equal(prevPublishStep('PREVIEW'), 'PRICE');
});

test('validateListingStep (mobile) : erreurs ciblées par champ', () => {
  const photoErr = validateListingStep('PHOTOS', {
    images: [],
    title: '',
    categoryId: null,
    condition: 'VERY_GOOD',
    price: '',
  });
  assert.equal(Boolean(photoErr.images), true);

  const infoErr = validateListingStep('INFO', {
    images: ['a.jpg'],
    title: '',
    categoryId: null,
    condition: 'VERY_GOOD',
    price: '',
  });
  assert.equal(Boolean(infoErr.title), true);
  assert.equal(Boolean(infoErr.categoryId), true);

  const priceErr = validateListingStep('PRICE', {
    images: ['a.jpg'],
    title: 'Boubou Bazin',
    categoryId: 1,
    condition: 'VERY_GOOD',
    price: '80',
  });
  assert.equal(Boolean(priceErr.price), true);

  const ok = validateListingStep('PREVIEW', {
    images: ['a.jpg'],
    title: 'Boubou Bazin',
    categoryId: 1,
    condition: 'VERY_GOOD',
    price: '12000',
  });
  assert.deepEqual(ok, {});
});

test('extractListingServerErrors et estimateSellerPayout (mobile)', () => {
  const res = extractListingServerErrors({
    response: {
      status: 400,
      data: {
        data: { price: 'Le prix minimum est de 100 FCFA' },
      },
    },
  });
  assert.equal(res.fieldErrors.price, 'Le prix minimum est de 100 FCFA');
  assert.deepEqual(estimateSellerPayout(10000), { commission: 2000, netPayout: 8000 });
});
