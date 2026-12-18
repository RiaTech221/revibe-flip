/**
 * Images des catégories : mapping slug (API Category.slug) -> fichier
 * statique servi par le backend via /api/uploads/categories/<fichier>.
 * Les assets sont commités dans backend/uploads/categories/.
 */

const CATEGORY_IMAGE_BY_SLUG: Record<string, string> = {
  femmes: 'femmes.jpg',
  hommes: 'hommes.jpg',
  'traditionnel-wax': 'wax-bazin.jpg',
  chaussures: 'chaussures.jpg',
  accessoires: 'sacs-cuir.jpg',
  enfants: 'enfants.jpg',
  robes: 'robes-soiree.jpg',
  'maison-deco': 'maison-deco.jpg',
  'grandes-tailles': 'mode-curvy.jpg',
  sportswear: 'sportswear.jpg',
  'beaute-soins': 'beaute-soins.jpg',
  bijoux: 'bijoux.jpg',
  jeans: 'jeans-denim.jpg',
  lingerie: 'lingerie.jpg',
  vestes: 'vestes.jpg',
  createurs: 'createurs-dakar.jpg',
};

export function getCategoryImagePath(category?: { slug?: string | null } | null): string | null {
  const file = category?.slug ? CATEGORY_IMAGE_BY_SLUG[category.slug] : undefined;
  return file ? `/api/uploads/categories/${file}` : null;
}
