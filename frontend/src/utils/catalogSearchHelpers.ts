export interface CatalogSearchParamsInput {
  query?: string | null;
  categoryId?: number | string | null;
  maxPrice?: number | string | null;
}

export interface ActiveCatalogFiltersInput {
  query?: string;
  categoryId?: string;
  selectedSubcategory?: string;
  condition?: string;
  minPrice?: string;
  maxPrice?: string;
  selectedSize?: string;
  selectedColor?: string;
  selectedFabric?: string;
  city?: string;
  under10kOnly?: boolean;
  dakarOnly?: boolean;
  topConditionOnly?: boolean;
}

/**
 * Construit une URL /catalog propre à partir des paramètres de recherche et de catégorie.
 */
export function buildCatalogSearchUrl(input: CatalogSearchParamsInput): string {
  const params = new URLSearchParams();

  const trimmedQuery = (input.query || '').trim();
  if (trimmedQuery) {
    params.set('query', trimmedQuery);
  }

  if (input.categoryId !== undefined && input.categoryId !== null && String(input.categoryId).trim() !== '') {
    params.set('categoryId', String(input.categoryId).trim());
  }

  if (input.maxPrice !== undefined && input.maxPrice !== null && String(input.maxPrice).trim() !== '') {
    params.set('maxPrice', String(input.maxPrice).trim());
  }

  const qs = params.toString();
  return qs ? `/catalog?${qs}` : '/catalog';
}

/**
 * Compte le nombre de filtres actifs sans doublonner les raccourcis rapides et leurs champs associés.
 */
export function countActiveCatalogFilters(filters: ActiveCatalogFiltersInput): number {
  let count = 0;
  if (filters.query && filters.query.trim()) count += 1;
  if (filters.categoryId && filters.categoryId.trim()) count += 1;
  if (filters.selectedSubcategory && filters.selectedSubcategory.trim()) count += 1;
  if ((filters.condition && filters.condition.trim()) || filters.topConditionOnly) count += 1;
  if ((filters.minPrice && filters.minPrice.trim()) || (filters.maxPrice && filters.maxPrice.trim()) || filters.under10kOnly) {
    count += 1;
  }
  if (filters.selectedSize && filters.selectedSize.trim()) count += 1;
  if (filters.selectedColor && filters.selectedColor.trim()) count += 1;
  if (filters.selectedFabric && filters.selectedFabric.trim()) count += 1;
  if ((filters.city && filters.city.trim()) || filters.dakarOnly) count += 1;
  return count;
}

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
