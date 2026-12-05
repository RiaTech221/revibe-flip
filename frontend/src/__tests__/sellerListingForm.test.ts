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

test('PUBLISH_STEPS : 4 étapes guidées (Photos -> Informations -> Prix -> Aperçu)', () => {
  assert.deepEqual(
    PUBLISH_STEPS.map((s) => s.id),
    ['PHOTOS', 'INFO', 'PRICE', 'PREVIEW']
  );
  assert.equal(nextPublishStep('PHOTOS'), 'INFO');
  assert.equal(nextPublishStep('INFO'), 'PRICE');
  assert.equal(nextPublishStep('PRICE'), 'PREVIEW');
  assert.equal(nextPublishStep('PREVIEW'), 'PREVIEW');
  assert.equal(prevPublishStep('PREVIEW'), 'PRICE');
  assert.equal(prevPublishStep('PRICE'), 'INFO');
  assert.equal(prevPublishStep('INFO'), 'PHOTOS');
  assert.equal(prevPublishStep('PHOTOS'), 'PHOTOS');
});

test('validateListingStep : renvoie les erreurs précises par champ', () => {
  const emptyPhotos = validateListingStep('PHOTOS', {
    images: [],
    title: '',
    categoryId: 0,
    condition: 'VERY_GOOD',
    price: '',
  });
  assert.equal(Boolean(emptyPhotos.images), true);

  const badInfo = validateListingStep('INFO', {
    images: ['a.jpg'],
    title: 'ab',
    categoryId: 0,
    condition: '',
    price: '',
  });
  assert.equal(Boolean(badInfo.title), true);
  assert.equal(Boolean(badInfo.categoryId), true);
  assert.equal(Boolean(badInfo.condition), true);

  const badPrice = validateListingStep('PRICE', {
    images: ['a.jpg'],
    title: 'Robe Wax neuve',
    categoryId: 2,
    condition: 'VERY_GOOD',
    price: 50,
    originalPrice: 40,
  });
  assert.equal(Boolean(badPrice.price), true);
  assert.equal(Boolean(badPrice.originalPrice), true);

  const valid = validateListingStep('PREVIEW', {
    images: ['a.jpg'],
    title: 'Robe Wax neuve',
    categoryId: 2,
    condition: 'VERY_GOOD',
    price: 15000,
    originalPrice: 25000,
  });
  assert.deepEqual(valid, {});
});

test('extractListingServerErrors : mappe les erreurs serveur 400 par champ et gère les erreurs réseau', () => {
  const fromValidation = extractListingServerErrors({
    response: {
      status: 400,
      data: {
        message: 'Erreur de validation des champs.',
        data: {
          title: "Le titre de l'annonce est obligatoire",
          price: 'Le prix minimum est de 100 FCFA',
        },
      },
    },
  });
  assert.equal(fromValidation.fieldErrors.title, "Le titre de l'annonce est obligatoire");
  assert.equal(fromValidation.fieldErrors.price, 'Le prix minimum est de 100 FCFA');

  const fromNetwork = extractListingServerErrors({ code: 'ERR_NETWORK' });
  assert.equal(Object.keys(fromNetwork.fieldErrors).length, 0);
  assert.equal(Boolean(fromNetwork.generalError), true);
});

test('estimateSellerPayout : calcule commission 20 % et net vendeur', () => {
  assert.deepEqual(estimateSellerPayout(25000), { commission: 5000, netPayout: 20000 });
  assert.deepEqual(estimateSellerPayout(0), { commission: 0, netPayout: 0 });
});
