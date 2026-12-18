export const ADMIN_FINANCE_UNLOCK_KEY = 'revibe_admin_finance_unlocked';
export const FINANCE_ACCESS_CODE = 'FINANCE2026';

export interface FinanceStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function resolveDefaultSessionStorage(): FinanceStorageLike | null {
  try {
    return typeof globalThis !== 'undefined' && 'sessionStorage' in globalThis
      ? globalThis.sessionStorage
      : null;
  } catch {
    return null;
  }
}

/**
 * Vérifie si le code d'accès financier a été validé dans la session courante.
 */
export function isAdminFinanceUnlocked(storage?: FinanceStorageLike | null): boolean {
  const target = storage === undefined ? resolveDefaultSessionStorage() : storage;
  if (!target) return false;
  try {
    return target.getItem(ADMIN_FINANCE_UNLOCK_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Valide le code d'accès Finance et mémorise le déverrouillage pour la session.
 */
export function unlockAdminFinanceAccess(
  code: string,
  storage?: FinanceStorageLike | null
): boolean {
  if (code.trim() !== FINANCE_ACCESS_CODE) {
    return false;
  }
  const target = storage === undefined ? resolveDefaultSessionStorage() : storage;
  if (target) {
    try {
      target.setItem(ADMIN_FINANCE_UNLOCK_KEY, 'true');
    } catch {
      // Stockage navigateur indisponible ou restreint
    }
  }
  return true;
}

/**
 * Reverrouille l'accès Administrateur à l'espace Gestion Finance.
 */
export function lockAdminFinanceAccess(storage?: FinanceStorageLike | null): void {
  const target = storage === undefined ? resolveDefaultSessionStorage() : storage;
  if (!target) return;
  try {
    target.removeItem(ADMIN_FINANCE_UNLOCK_KEY);
  } catch {
    // Stockage navigateur indisponible ou restreint
  }
}
