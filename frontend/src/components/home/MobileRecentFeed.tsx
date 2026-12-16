/**
 * Section « Nouveautés récentes » mobile ReVibe FliP
 *
 * Reproduit la section feed de l'écran d'accueil natif (`HomeScreen`) :
 *  * - En-tête « Nouveautés récentes » + lien « Voir le feed » -> /catalog
 *  * - Grille 2 colonnes de ProductCard (sans onglets de filtrage)
 *
 * Visible uniquement sous le breakpoint `sm` ; sur desktop la section
 * vitrine à onglets (HomeShowcaseSection) est conservée.
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { Product } from '../../types';
import { ProductCard } from '../ProductCard';

interface MobileRecentFeedProps {
  products: Product[];
  loading?: boolean;
}

const MAX_PRODUCTS = 8;

export const MobileRecentFeed: React.FC<MobileRecentFeedProps> = ({ products, loading }) => {
  const recent = products.slice(0, MAX_PRODUCTS);

  return (
    <section className="sm:hidden mt-4" aria-label="Nouveautés récentes">
      <div className="flex items-center justify-between px-4 mt-5 mb-2.5">
        <h2 className="text-[17px] font-bold text-slate-900">Nouveautés récentes</h2>
        <Link
          to="/catalog"
          className="text-[13px] font-semibold text-purple-700 hover:text-purple-800"
        >
          Voir le feed
        </Link>
      </div>

      {loading && recent.length === 0 ? (
        <div className="grid grid-cols-2 gap-3 px-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              aria-hidden="true"
              className="aspect-[3/4] rounded-2xl bg-slate-200/70 motion-safe:animate-pulse"
            />
          ))}
        </div>
      ) : recent.length === 0 ? null : (
        <div className="grid grid-cols-2 gap-3 px-4 pb-4">
          {recent.map((prod) => (
            <ProductCard key={prod.id} product={prod} />
          ))}
        </div>
      )}
    </section>
  );
};
