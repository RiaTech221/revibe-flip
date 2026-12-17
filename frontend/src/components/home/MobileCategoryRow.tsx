/**
 * Rangée « Catégories populaires » mobile ReVibe FliP
 *
 * Reproduit fidèlement la section catégories de l'écran d'accueil natif
 * (`mobile/src/screens/HomeScreen.tsx`) :
 *  * - En-tête de section + lien « Tout voir »
 *  * - Défilement horizontal de cartes : photo de catégorie (fallback icône) + nom
 *  * - Données : vraies catégories de l'API (Category.slug -> image /api/uploads/categories)
 *  * - Tap -> /catalog?categoryId=<id> (équivalent de Catalogue?categoryId)
 *
 * Visible uniquement sous le breakpoint `sm`.
 */

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Category } from '../../types';
import { getCategoryIcon } from '../../utils/categoryIcons';
import { getCategoryImagePath } from '../../utils/categoryImages';
import { formatImageUrl } from '../../utils/imageUrl';
import { buildCatalogSearchUrl } from '../../utils/catalogSearchHelpers';

interface MobileCategoryRowProps {
  categories: Category[];
}

export const CategoryAvatar: React.FC<{ category: Category; sizeClass: string; iconSize?: number }> = ({
  category,
  sizeClass,
  iconSize = 22,
}) => {
  const [hasError, setHasError] = useState(false);
  const imagePath = getCategoryImagePath(category);
  const imageUrl = imagePath ? formatImageUrl(imagePath) : null;
  const Icon = getCategoryIcon(category.icon);

  if (!imageUrl || hasError) {
    return (
      <span
        className={`${sizeClass} rounded-full bg-purple-50 border border-purple-200 flex items-center justify-center`}
      >
        <Icon size={iconSize} color="#7e22ce" />
      </span>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={category.name}
      loading="lazy"
      decoding="async"
      onError={() => setHasError(true)}
      className={`${sizeClass} rounded-full object-cover object-top border border-slate-200 bg-slate-50`}
    />
  );
};

export const MobileCategoryRow: React.FC<MobileCategoryRowProps> = ({ categories }) => {
  const sorted = [...categories]
    .filter((cat) => cat.active !== false)
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

  if (sorted.length === 0) return null;

  return (
    <section className="sm:hidden mt-4 mb-2" aria-label="Catégories populaires">
      <div className="flex items-center justify-between px-4 mt-4 mb-2.5">
        <h2 className="text-[17px] font-bold text-slate-900">Catégories populaires</h2>
        <Link
          to="/categories"
          className="text-[13px] font-semibold text-purple-700 hover:text-purple-800"
        >
          Tout voir
        </Link>
      </div>

      <div className="flex gap-3 overflow-x-auto no-scrollbar px-4 py-1">
        {sorted.map((cat) => (
          <Link
            key={cat.id}
            to={buildCatalogSearchUrl({ categoryId: cat.id })}
            className="flex flex-col items-center w-[76px] shrink-0"
          >
            <CategoryAvatar category={cat} sizeClass="w-14 h-14 mb-1.5" />
            <span className="text-[11px] font-semibold text-slate-900 text-center leading-[14px] line-clamp-2">
              {cat.name}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
};
