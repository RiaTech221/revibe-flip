import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCatalogSearchUrl,
  countActiveCatalogFilters,
  getProductDiscountPercent,
  isProductAvailableForPurchase,
} from '../utils/catalogSearchHelpers.ts';

test('buildCatalogSearchUrl : construit des URLs propres pour accueil et filtres', () => {
  assert.equal(buildCatalogSearchUrl({}), '/catalog');
  assert.equal(buildCatalogSearchUrl({ query: '   ' }), '/catalog');
  assert.equal(buildCatalogSearchUrl({ query: '  boubou wax  ' }), '/catalog?query=boubou+wax');
  assert.equal(
    buildCatalogSearchUrl({ query: 'robe', categoryId: 3, maxPrice: 10000 }),
    '/catalog?query=robe&categoryId=3&maxPrice=10000'
  );
  assert.equal(buildCatalogSearchUrl({ categoryId: 1 }), '/catalog?categoryId=1');
});

test('countActiveCatalogFilters : compte les filtres actifs sans doublonner les raccourcis', () => {
  assert.equal(countActiveCatalogFilters({}), 0);
  assert.equal(
    countActiveCatalogFilters({
      query: 'nike',
      categoryId: '4',
      maxPrice: '10000',
      under10kOnly: true,
      city: 'Dakar',
      dakarOnly: true,
    }),
    4
  );
  assert.equal(
    countActiveCatalogFilters({
      minPrice: '5000',
      maxPrice: '15000',
      condition: 'VERY_GOOD',
      topConditionOnly: true,
    }),
    2
  );
});

test('getProductDiscountPercent et isProductAvailableForPurchase', () => {
  assert.equal(getProductDiscountPercent(15000, 25000), 40);
  assert.equal(getProductDiscountPercent(25000, 25000), null);
  assert.equal(getProductDiscountPercent(25000, 20000), null);
  assert.equal(getProductDiscountPercent(15000, undefined), null);

  assert.equal(isProductAvailableForPurchase('ACTIVE'), true);
  assert.equal(isProductAvailableForPurchase(undefined), true);
  assert.equal(isProductAvailableForPurchase('SOLD'), false);
  assert.equal(isProductAvailableForPurchase('RESERVED'), false);
  assert.equal(isProductAvailableForPurchase('INACTIVE'), false);
});
