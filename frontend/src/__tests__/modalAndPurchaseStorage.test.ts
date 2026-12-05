import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNextFocusIndex,
  isTopModal,
  pushModalToStack,
  removeModalFromStack,
  createScrollLockState,
  lockScroll,
  unlockScroll,
} from '../utils/modalHelpers.ts';
import {
  clearPurchaseStorage,
  PURCHASE_LOCAL_STORAGE_KEYS,
  PURCHASE_SESSION_STORAGE_KEYS,
} from '../utils/purchaseStorage.ts';

test('getNextFocusIndex : renvoie null si aucun élément focalisable', () => {
  assert.equal(getNextFocusIndex(0, 0, false), null);
  assert.equal(getNextFocusIndex(-1, 0, true), null);
  assert.equal(getNextFocusIndex(0, -2, false), null);
});

test('getNextFocusIndex : boucle dans les deux sens (Tab et Maj+Tab)', () => {
  // Avance normale
  assert.equal(getNextFocusIndex(0, 3, false), 1);
  assert.equal(getNextFocusIndex(1, 3, false), 2);
  // Boucle fin -> début
  assert.equal(getNextFocusIndex(2, 3, false), 0);
  // Hors bornes vers l'avant -> premier élément
  assert.equal(getNextFocusIndex(-1, 3, false), 0);

  // Recul normal (Maj+Tab)
  assert.equal(getNextFocusIndex(2, 3, true), 1);
  assert.equal(getNextFocusIndex(1, 3, true), 0);
  // Boucle début -> fin
  assert.equal(getNextFocusIndex(0, 3, true), 2);
  // Hors bornes vers l'arrière -> dernier élément
  assert.equal(getNextFocusIndex(-1, 3, true), 2);

  // Un seul élément focalisable reste sur 0
  assert.equal(getNextFocusIndex(0, 1, false), 0);
  assert.equal(getNextFocusIndex(0, 1, true), 0);
});

test('pile de modales : seule la modale la plus haute réagit à Échap', () => {
  let stack: string[] = [];
  assert.equal(isTopModal(stack, 'cart'), false);

  stack = pushModalToStack(stack, 'cart');
  assert.equal(isTopModal(stack, 'cart'), true);

  stack = pushModalToStack(stack, 'conflict');
  assert.equal(isTopModal(stack, 'cart'), false);
  assert.equal(isTopModal(stack, 'conflict'), true);

  stack = removeModalFromStack(stack, 'conflict');
  assert.equal(isTopModal(stack, 'cart'), true);
  assert.equal(isTopModal(stack, 'conflict'), false);

  stack = removeModalFromStack(stack, 'cart');
  assert.equal(isTopModal(stack, 'cart'), false);
});

test('verrou de défilement : restaure la valeur d’origine à 0 sans jamais passer sous 0', () => {
  const initial = createScrollLockState();

  // Déverrouiller à vide ne descend jamais sous 0
  const noopUnlock = unlockScroll(initial);
  assert.equal(noopUnlock.state.count, 0);
  assert.equal(noopUnlock.overflowToApply, null);

  // Premier verrou : mémorise la valeur d'origine et applique hidden
  const firstLock = lockScroll(initial, 'auto');
  assert.equal(firstLock.state.count, 1);
  assert.equal(firstLock.state.originalOverflow, 'auto');
  assert.equal(firstLock.overflowToApply, 'hidden');

  // Deuxième verrou (modale empilée) : conserve la valeur d'origine initiale
  const secondLock = lockScroll(firstLock.state, 'hidden');
  assert.equal(secondLock.state.count, 2);
  assert.equal(secondLock.state.originalOverflow, 'auto');
  assert.equal(secondLock.overflowToApply, 'hidden');

  // Premier déverrouillage : compteur passe à 1, ne restaure pas encore
  const firstUnlock = unlockScroll(secondLock.state);
  assert.equal(firstUnlock.state.count, 1);
  assert.equal(firstUnlock.overflowToApply, null);

  // Dernier déverrouillage : compteur retombe à 0, restaure 'auto'
  const finalUnlock = unlockScroll(firstUnlock.state);
  assert.equal(finalUnlock.state.count, 0);
  assert.equal(finalUnlock.state.originalOverflow, null);
  assert.equal(finalUnlock.overflowToApply, 'auto');

  // Déverrouillage supplémentaire : reste à 0
  const extraUnlock = unlockScroll(finalUnlock.state);
  assert.equal(extraUnlock.state.count, 0);
  assert.equal(extraUnlock.overflowToApply, null);
});

test('clearPurchaseStorage : supprime uniquement les clés panier et paiement en attente', () => {
  const localMap = new Map<string, string>([
    ['revibe_cart_items', '[{"id":1}]'],
    ['revibe_cart_seller_id', '42'],
    ['revibe_cart_seller_name', 'Aminata'],
    ['autre_cle_locale', 'conserver'],
  ]);
  const sessionMap = new Map<string, string>([
    ['revibe_pending_payment_order_id', '99'],
    ['revibe_logged_out', '1'],
  ]);

  const fakeLocal = {
    removeItem: (key: string) => {
      localMap.delete(key);
    },
  };
  const fakeSession = {
    removeItem: (key: string) => {
      sessionMap.delete(key);
    },
  };

  clearPurchaseStorage({ localStorage: fakeLocal, sessionStorage: fakeSession });

  for (const key of PURCHASE_LOCAL_STORAGE_KEYS) {
    assert.equal(localMap.has(key), false, `La clé ${key} doit être supprimée`);
  }
  for (const key of PURCHASE_SESSION_STORAGE_KEYS) {
    assert.equal(sessionMap.has(key), false, `La clé ${key} doit être supprimée`);
  }
  assert.equal(localMap.get('autre_cle_locale'), 'conserver');
  assert.equal(sessionMap.get('revibe_logged_out'), '1');
});

test('clearPurchaseStorage : ne lève pas d’erreur si le stockage est indisponible ou rejette', () => {
  assert.doesNotThrow(() => {
    clearPurchaseStorage({ localStorage: null, sessionStorage: null });
  });

  const throwingStorage = {
    removeItem: () => {
      throw new Error('SecurityError: storage disabled');
    },
  };

  assert.doesNotThrow(() => {
    clearPurchaseStorage({ localStorage: throwingStorage, sessionStorage: throwingStorage });
  });
});
