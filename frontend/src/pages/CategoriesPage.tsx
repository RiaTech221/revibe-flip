/**
 * Page « Toutes les catégories » ReVibe FliP
 *
 * Reproduit l'écran CategoriesScreen de l'app native :
 *  * - Grille 2 colonnes de grandes cartes (icône Lucide, nom, description)
 *  * - Lien « Explorer » -> catalogue filtré par catégorie
 *  * - Données : vraies catégories de l'API
 *
 * Accessible depuis « Tout voir » de la rangée « Catégories populaires »
 * de l'accueil mobile.
 */

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { categoryApi } from '../services/api';
import { Category } from '../types';
import { getCategoryIcon } from '../utils/categoryIcons';
import { buildCatalogSearchUrl } from '../utils/catalogSearchHelpers';

export const CategoriesPage: React.FC = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    categoryApi
      .getAll()
      .then((res) => {
        if (res.data?.data) setCategories(res.data.data);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const sorted = [...categories]
    .filter((cat) => cat.active !== false)
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

  return (
    <div className="min-h-screen bg-[#f8fafc]">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-8">
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <div className="w-10 h-10 rounded-full border-4 border-purple-200 border-t-purple-700 animate-spin" />
          </div>
        ) : sorted.length === 0 ? (
          <p className="text-center text-sm text-slate-500 py-16">
            Aucune catégorie disponible pour le moment.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {sorted.map((cat) => {
              const Icon = getCategoryIcon(cat.icon);
              return (
                <Link
                  key={cat.id}
                  to={buildCatalogSearchUrl({ categoryId: cat.id })}
                  className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col items-center text-center shadow-sm hover:border-purple-300 hover:shadow-md transition-all"
                >
                  <span className="w-[60px] h-[60px] rounded-full bg-purple-50 border border-purple-200 flex items-center justify-center mb-3">
                    <Icon size={26} color="#7e22ce" />
                  </span>
                  <span className="text-[15px] font-extrabold text-slate-900 leading-5 line-clamp-2 mb-1">
                    {cat.name}
                  </span>
                  {cat.description && (
                    <span className="text-[11px] text-slate-500 leading-[15px] line-clamp-2 mb-2">
                      {cat.description}
                    </span>
                  )}
                  <span className="mt-auto inline-flex items-center gap-0.5 text-[12px] font-bold text-purple-700">
                    Explorer
                    <ChevronRight size={14} color="#7e22ce" />
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
