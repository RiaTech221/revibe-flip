import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_FINANCE_UNLOCK_KEY,
  FINANCE_ACCESS_CODE,
  isAdminFinanceUnlocked,
  lockAdminFinanceAccess,
  unlockAdminFinanceAccess,
  type FinanceStorageLike,
} from '../utils/financeAccess.ts';

function createMemoryStorage(): FinanceStorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => (store.has(key) ? store.get(key)! : null),
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

test('FINANCE_ACCESS_CODE vaut FINANCE2026 et le verrou est fermé par défaut', () => {
  const storage = createMemoryStorage();
  assert.equal(FINANCE_ACCESS_CODE, 'FINANCE2026');
  assert.equal(isAdminFinanceUnlocked(storage), false);
});

test('unlockAdminFinanceAccess rejette un code erroné et accepte FINANCE2026', () => {
  const storage = createMemoryStorage();

  assert.equal(unlockAdminFinanceAccess('NDIITTECH2026', storage), false);
  assert.equal(unlockAdminFinanceAccess('finance2026', storage), false);
  assert.equal(isAdminFinanceUnlocked(storage), false);

  assert.equal(unlockAdminFinanceAccess('  FINANCE2026  ', storage), true);
  assert.equal(storage.getItem(ADMIN_FINANCE_UNLOCK_KEY), 'true');
  assert.equal(isAdminFinanceUnlocked(storage), true);
});

test('lockAdminFinanceAccess supprime uniquement le verrou finance et tolère les erreurs de stockage', () => {
  const storage = createMemoryStorage();
  unlockAdminFinanceAccess('FINANCE2026', storage);
  assert.equal(isAdminFinanceUnlocked(storage), true);

  lockAdminFinanceAccess(storage);
  assert.equal(isAdminFinanceUnlocked(storage), false);

  const brokenStorage: FinanceStorageLike = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(isAdminFinanceUnlocked(brokenStorage), false);
  assert.equal(unlockAdminFinanceAccess('FINANCE2026', brokenStorage), true);
  assert.doesNotThrow(() => lockAdminFinanceAccess(brokenStorage));
});
