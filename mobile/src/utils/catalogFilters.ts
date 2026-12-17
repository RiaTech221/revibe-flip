/**
 * Filtres du catalogue mobile — miroir de la logique web
 * (frontend/src/pages/CatalogPage.tsx + CatalogFilterSidebar).
 *
 * Répartition identique au web :
 *  - params serveur : query, categoryId, condition, minPrice, maxPrice,
 *    size, city, sortBy, sortDir
 *  - filtrage local sur la page chargée : sous-rayons, couleur, matière,
 *    et les 3 raccourcis (sous 10 000 FCFA, Dakar, comme neuf)
 */

import { Product } from '../types';

export interface CatalogFilters {
  minPrice: string;
  maxPrice: string;
  condition: string;
  size: string;
  color: string;
  fabric: string;
  city: string;
  subcategory: string;
  under10k: boolean;
  dakarOnly: boolean;
  topCondition: boolean;
  sortBy: string;
  sortDir: 'asc' | 'desc';
}

export const EMPTY_CATALOG_FILTERS: CatalogFilters = {
  minPrice: '',
  maxPrice: '',
  condition: '',
  size: '',
  color: '',
  fabric: '',
  city: '',
  subcategory: '',
  under10k: false,
  dakarOnly: false,
  topCondition: false,
  sortBy: 'createdAt',
  sortDir: 'desc',
};

export const SIZES_LIST = ['XS', 'S', 'M', 'L', 'XL', '2XL', '36', '38', '40', '42', '44', 'Unique'];

export const COLOR_OPTIONS: { name: string; hex: string }[] = [
  { name: 'Noir', hex: '#0f172a' },
  { name: 'Blanc', hex: '#f8fafc' },
  { name: 'Bleu', hex: '#2563eb' },
  { name: 'Rouge', hex: '#dc2626' },
  { name: 'Vert', hex: '#16a34a' },
  { name: 'Jaune', hex: '#eab308' },
  { name: 'Violet', hex: '#9333ea' },
  { name: 'Doré / Wax', hex: '#f59e0b' },
];

export const FABRICS_LIST = [
  'Wax authentique',
  'Bazin Riche Getzner',
  'Lin respirant',
  'Cuir artisanal',
  'Coton 100%',
  'Soie & Satin',
];

export const CITIES_LIST = ['Dakar', 'Thiès', 'Saint-Louis', 'Mbour', 'Ziguinchor', 'Kaolack', 'Touba'];

export const CONDITION_OPTIONS: { value: string; label: string }[] = [
  { value: 'NEW_WITH_TAG', label: 'Neuf avec étiquette' },
  { value: 'VERY_GOOD', label: 'Très bon état' },
  { value: 'GOOD', label: 'Bon état' },
  { value: 'SATISFACTORY', label: 'État satisfaisant' },
];

export const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: 'createdAt-desc', label: 'Plus récents d\u2019abord' },
  { value: 'price-asc', label: 'Prix croissant' },
  { value: 'price-desc', label: 'Prix décroissant' },
  { value: 'viewCount-desc', label: 'Popularité & Vues' },
];

/** Sous-rayons codés en dur par categoryId — identique au web (CatalogPage). */
export const CATEGORY_SUBCATEGORIES: Record<string, { label: string; query: string }[]> = {
  '1': [
    { label: 'Tops, blouses & chemisiers pour femmes', query: 'top' },
    { label: 'Bas & jupes pour femme', query: 'jupe' },
    { label: 'Robes & tenues de soirée', query: 'robe' },
    { label: 'Jeans & pantalons pour femmes', query: 'pantalon' },
    { label: 'Costumes & tailleurs pour femmes', query: 'costume' },
    { label: 'Ensembles assortis & Wax', query: 'ensemble' },
    { label: 'Vêtements d\u2019extérieur & vestes', query: 'veste' },
    { label: 'Combinaisons chic', query: 'combinaison' },
  ],
  '2': [
    { label: 'Chemises col mao & lin pour hommes', query: 'chemise' },
    { label: 'Pantalons, jeans & chinos', query: 'pantalon' },
    { label: 'Polos & t-shirts pour hommes', query: 'polo' },
    { label: 'Boubous & caftans traditionnels', query: 'boubou' },
    { label: 'Costumes, vestes & blazers', query: 'costume' },
    { label: 'Sweats & vestes légères', query: 'veste' },
  ],
  '3': [
    { label: 'Grands Boubous Bazin Getzner Riche', query: 'bazin' },
    { label: 'Robes & ensembles Wax Woodin', query: 'woodin' },
    { label: 'Couture sénégalaise brodée main', query: 'brodé' },
    { label: 'Coupons & tissus au mètre', query: 'tissu' },
    { label: 'Accessoires & étoles Wax', query: 'étole' },
  ],
  '4': [
    { label: 'Baskets & sneakers Nike / Adidas', query: 'basket sneaker' },
    { label: 'Sandales cuir & nu-pieds touareg', query: 'sandale' },
    { label: 'Talons hauts & escarpins', query: 'talon' },
    { label: 'Mocassins & chaussures de ville', query: 'mocassin' },
    { label: 'Mules & claquettes', query: 'mule' },
  ],
  '5': [
    { label: 'Sacs cabas & sacs à main', query: 'sac' },
    { label: 'Cuir artisanal de Ngaye Mékhé', query: 'ngaye' },
    { label: 'Pochettes & sacs bandoulière', query: 'pochette' },
    { label: 'Portefeuilles & ceintures cuir', query: 'portefeuille' },
  ],
  '6': [
    { label: 'Filles (Robes & Ensembles)', query: 'fille' },
    { label: 'Garçons (Chemises & Pantalons)', query: 'garçon' },
    { label: 'Bébés & Naissance', query: 'bébé' },
    { label: 'Ensembles & pyjamas', query: 'ensemble' },
  ],
};

export function countActiveFilters(f: CatalogFilters): number {
  let count = 0;
  if (f.minPrice || f.maxPrice) count += 1;
  if (f.condition) count += 1;
  if (f.size) count += 1;
  if (f.color) count += 1;
  if (f.fabric) count += 1;
  if (f.city) count += 1;
  if (f.subcategory) count += 1;
  if (f.under10k) count += 1;
  if (f.dakarOnly) count += 1;
  if (f.topCondition) count += 1;
  return count;
}

/** Paramètres envoyés au endpoint /products (identiques au web). */
export function toSearchParams(f: CatalogFilters): Record<string, any> {
  const params: Record<string, any> = { limit: 40 };
  if (f.condition) params.condition = f.condition;
  if (f.minPrice) params.minPrice = f.minPrice;
  if (f.maxPrice) params.maxPrice = f.maxPrice;
  if (f.size) params.size = f.size;
  if (f.city) params.city = f.city;
  params.sortBy = f.sortBy;
  params.sortDir = f.sortDir;
  return params;
}

/** Filtrage local sur la page chargée — reprend la logique exacte du web. */
export function applyClientFilters(products: Product[], f: CatalogFilters): Product[] {
  let filtered = [...products];

  if (f.subcategory) {
    const sub = f.subcategory.toLowerCase();
    filtered = filtered.filter(
      (p) =>
        p.title.toLowerCase().includes(sub) ||
        (p.description && p.description.toLowerCase().includes(sub))
    );
  }

  if (f.under10k) {
    filtered = filtered.filter((p) => p.price <= 10000);
  } else if (f.maxPrice) {
    filtered = filtered.filter((p) => p.price <= Number(f.maxPrice));
  }

  if (f.minPrice) {
    filtered = filtered.filter((p) => p.price >= Number(f.minPrice));
  }

  if (f.dakarOnly) {
    filtered = filtered.filter((p) =>
      (p.locationCity || p.city || '').toLowerCase().includes('dakar')
    );
  } else if (f.city) {
    filtered = filtered.filter((p) =>
      (p.locationCity || p.city || '').toLowerCase().includes(f.city.toLowerCase())
    );
  }

  if (f.topCondition) {
    filtered = filtered.filter(
      (p) => p.condition === 'NEW_WITH_TAG' || p.condition === 'VERY_GOOD'
    );
  } else if (f.condition) {
    filtered = filtered.filter((p) => p.condition === f.condition);
  }

  if (f.size) {
    filtered = filtered.filter((p) => p.size === f.size);
  }

  if (f.color) {
    filtered = filtered.filter((p) =>
      (p.color || '').toLowerCase().includes(f.color.toLowerCase())
    );
  }

  if (f.fabric) {
    const fab = f.fabric.toLowerCase();
    filtered = filtered.filter(
      (p) =>
        p.title.toLowerCase().includes(fab) ||
        (p.description && p.description.toLowerCase().includes(fab))
    );
  }

  return filtered;
}
