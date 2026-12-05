export interface StorageLike {
  removeItem: (key: string) => void;
}

export interface PurchaseStorageTargets {
  localStorage?: StorageLike | null;
  sessionStorage?: StorageLike | null;
}

export const PURCHASE_LOCAL_STORAGE_KEYS = [
  'revibe_cart_items',
  'revibe_cart_seller_id',
  'revibe_cart_seller_name',
] as const;

export const PURCHASE_SESSION_STORAGE_KEYS = [
  'revibe_pending_payment_order_id',
] as const;

function safeRemoveKeys(
  storage: StorageLike | null | undefined,
  keys: readonly string[]
): void {
  if (!storage) return;
  for (const key of keys) {
    try {
      storage.removeItem(key);
    } catch {
      // Stockage navigateur indisponible ou restreint (navigation privée, quota)
    }
  }
}

function resolveDefaultStorage(): PurchaseStorageTargets {
  let local: StorageLike | null = null;
  let session: StorageLike | null = null;
  try {
    local = typeof globalThis !== 'undefined' && 'localStorage' in globalThis ? globalThis.localStorage : null;
  } catch {
    local = null;
  }
  try {
    session = typeof globalThis !== 'undefined' && 'sessionStorage' in globalThis ? globalThis.sessionStorage : null;
  } catch {
    session = null;
  }
  return { localStorage: local, sessionStorage: session };
}

/**
 * Purge uniquement les clés locales liées au panier et au paiement en attente.
 */
export function clearPurchaseStorage(storage?: PurchaseStorageTargets): void {
  const targets = storage ?? resolveDefaultStorage();
  safeRemoveKeys(targets.localStorage, PURCHASE_LOCAL_STORAGE_KEYS);
  safeRemoveKeys(targets.sessionStorage, PURCHASE_SESSION_STORAGE_KEYS);
}
