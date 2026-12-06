/**
 * Utilitaires catalogue mobile ReVibe FliP (port US-40)
 *
 * Fonctions pures partagées entre ProductCard et ProductDetailScreen :
 * calcul du pourcentage de remise et éligibilité à l'achat selon le statut.
 */

/**
 * Calcule le pourcentage d'économie par rapport au prix d'origine, ou null s'il n'y a pas de réduction.
 */
export function getProductDiscountPercent(
  price: number,
  originalPrice?: number | null
): number | null {
  if (!Number.isFinite(price) || price <= 0) return null;
  if (!originalPrice || !Number.isFinite(originalPrice) || originalPrice <= price) return null;
  const pct = Math.round(((originalPrice - price) / originalPrice) * 100);
  return pct > 0 ? pct : null;
}

/**
 * Indique si un article peut encore être acheté ou ajouté au panier.
 */
export function isProductAvailableForPurchase(status?: string | null): boolean {
  if (!status) return true;
  return status === 'ACTIVE';
}
