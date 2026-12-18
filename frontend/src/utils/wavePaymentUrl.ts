const LEGACY_PLACEHOLDER_PHONE = '+221 77 000 00 00';

/**
 * Valide qu'un lien de paiement Wave Business utilise exclusivement HTTPS sans identifiants intégrés.
 */
export function isAllowedWavePaymentUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Filtre l'ancien numéro factice afin de ne jamais afficher un faux numéro Wave marchand.
 */
export function normalizeWaveMerchantPhone(phone: string | null | undefined): string {
  const trimmed = (phone || '').trim();
  if (!trimmed || trimmed === LEGACY_PLACEHOLDER_PHONE) {
    return '';
  }
  return trimmed;
}
