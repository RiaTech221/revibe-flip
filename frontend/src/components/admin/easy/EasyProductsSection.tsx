import React, { useState } from 'react';
import {
  ShoppingBag,
  CheckCircle,
  XCircle,
  Eye,
  Trash2,
  Search,
  Check,
  AlertCircle,
  Tag,
} from 'lucide-react';
import { Product } from '../../../types';
import { InfoHoverButton } from './InfoHoverButton';

interface EasyProductsSectionProps {
  products: Product[];
  onSetProductStatus: (productId: number, status: string) => void;
  onDeleteProduct: (productId: number) => void;
  onViewProductDetail: (product: Product) => void;
  formatPrice: (amount?: number | null) => string;
}

export const EasyProductsSection: React.FC<EasyProductsSectionProps> = ({
  products,
  onSetProductStatus,
  onDeleteProduct,
  onViewProductDetail,
  formatPrice,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredProducts = products.filter((p) => {
    const matchesFilter =
      filter === 'ALL' ||
      (filter === 'ACTIVE' && p.status === 'ACTIVE') ||
      (filter === 'INACTIVE' && p.status !== 'ACTIVE');

    const matchesSearch =
      searchTerm.trim() === '' ||
      p.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.brand && p.brand.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.categoryName && p.categoryName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.seller?.fullName && p.seller.fullName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.locationCity && p.locationCity.toLowerCase().includes(searchTerm.toLowerCase()));

    return matchesFilter && matchesSearch;
  });

  const activeCount = products.filter((p) => p.status === 'ACTIVE').length;
  const pendingCount = products.filter((p) => p.status !== 'ACTIVE').length;

  return (
    <div className="space-y-3 animate-fadeIn">
      {/* 1. BARRE D'EN-TÊTE COMPACTE : TITRE + RECHERCHE + FILTRES */}
      <div className="bg-white rounded-2xl px-4 py-3 border border-gray-200/80 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 shrink-0">
          <h2 className="text-base sm:text-lg font-black text-gray-900">Vêtements</h2>
          <InfoHoverButton
            align="left"
            title="Gestion des vêtements"
            text="Décidez quels articles sont visibles sur le site. Cliquez sur une ligne ou sur l'icône œil pour consulter les détails complets de l'annonce."
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
          <div className="relative w-full sm:w-80 lg:w-96">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Rechercher par titre, marque, ville, vendeur..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-gray-100 p-0.5 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filter === 'ALL' ? 'bg-white text-purple-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Tous ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('ACTIVE')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filter === 'ACTIVE' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              En ligne ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('INACTIVE')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filter === 'INACTIVE' ? 'bg-white text-amber-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Masqués / Vendus ({pendingCount})
            </button>
          </div>
        </div>
      </div>

      {/* 2. TABLEAU SIMPLE & UTILISABLE DES ARTICLES */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        {filteredProducts.length === 0 ? (
          <div className="p-12 text-center">
            <ShoppingBag className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <h4 className="text-sm font-bold text-gray-800">Aucun vêtement trouvé</h4>
          </div>
        ) : (
          <>
            {/* Vue cartes mobile (< md) */}
            <div className="md:hidden divide-y divide-gray-100">
              {filteredProducts.map((p) => {
                const isActive = p.status === 'ACTIVE';
                const isSold = p.status === 'SOLD';
                const isReserved = p.status === 'RESERVED';
                const imageUrl = p.primaryImage || (p.images && p.images[0]) || null;

                return (
                  <div
                    key={`mobile-prod-${p.id}`}
                    onClick={() => onViewProductDetail(p)}
                    className="p-4 space-y-3 hover:bg-purple-50/30 cursor-pointer"
                  >
                    <div className="flex items-start gap-3">
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={p.title}
                          className="w-14 h-14 rounded-xl object-cover border border-gray-200 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-xl bg-purple-50 text-purple-400 flex items-center justify-center shrink-0 border border-purple-100">
                          <ShoppingBag className="w-6 h-6" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold text-sm text-gray-900 line-clamp-1">{p.title}</p>
                          {isActive ? (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              <Check className="w-3 h-3" />
                              <span>Visible</span>
                            </span>
                          ) : isSold ? (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-bold">
                              <Tag className="w-3 h-3" />
                              <span>Vendu</span>
                            </span>
                          ) : isReserved ? (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                              <AlertCircle className="w-3 h-3" />
                              <span>Réservé</span>
                            </span>
                          ) : (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                              <AlertCircle className="w-3 h-3" />
                              <span>Masqué</span>
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-500 mt-0.5 truncate">
                          {p.categoryName || '-'} • {p.locationCity || 'Dakar'} • {p.seller?.fullName || 'Vendeur'}
                        </p>
                        <p className="text-sm font-black text-purple-700 mt-1">{formatPrice(p.price)}</p>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-2 pt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onViewProductDetail(p)}
                        className="min-h-[40px] flex-1 px-3 py-2 rounded-xl bg-gray-100 hover:bg-purple-100 text-gray-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                        <span>Voir</span>
                      </button>

                      {!isSold && !isReserved && (
                        isActive ? (
                          <button
                            type="button"
                            onClick={() => onSetProductStatus(p.id, 'INACTIVE')}
                            className="min-h-[40px] flex-1 px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                            <span>Masquer</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSetProductStatus(p.id, 'ACTIVE')}
                            className="min-h-[40px] flex-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle className="w-4 h-4" />
                            <span>Valider</span>
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        onClick={() => onDeleteProduct(p.id)}
                        title="Supprimer définitivement"
                        aria-label="Supprimer définitivement"
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Vue tableau desktop (>= md) */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Article</th>
                  <th className="px-4 py-3">Rayon &amp; Ville</th>
                  <th className="px-4 py-3">Vendeur</th>
                  <th className="px-4 py-3">Prix</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredProducts.map((p) => {
                  const isActive = p.status === 'ACTIVE';
                  const isSold = p.status === 'SOLD';
                  const isReserved = p.status === 'RESERVED';
                  const imageUrl = p.primaryImage || (p.images && p.images[0]) || null;

                  return (
                    <tr
                      key={p.id}
                      onClick={() => onViewProductDetail(p)}
                      className="hover:bg-purple-50/40 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={p.title}
                              className="w-11 h-11 rounded-xl object-cover border border-gray-200 shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-400 flex items-center justify-center shrink-0 border border-purple-100">
                              <ShoppingBag className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-gray-900 truncate max-w-[220px]">
                              {p.title}
                            </div>
                            <div className="text-[11px] text-gray-400">
                              {p.brand || p.conditionLabel || p.condition}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-purple-700">
                          {p.categoryName || '-'}
                        </div>
                        <div className="text-[11px] text-gray-400">
                          {p.locationCity || 'Dakar'}
                        </div>
                      </td>

                      <td className="px-4 py-3 font-semibold text-gray-700 whitespace-nowrap">
                        {p.seller?.fullName || 'Vendeur'}
                      </td>

                      <td className="px-4 py-3 font-black text-gray-900 whitespace-nowrap">
                        {formatPrice(p.price)}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                            <Check className="w-3 h-3" />
                            <span>Visible</span>
                          </span>
                        ) : isSold ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 text-white text-[11px] font-bold">
                            <Tag className="w-3 h-3" />
                            <span>Vendu</span>
                          </span>
                        ) : isReserved ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 text-[11px] font-bold">
                            <AlertCircle className="w-3 h-3" />
                            <span>Réservé</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                            <AlertCircle className="w-3 h-3" />
                            <span>Masqué</span>
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center justify-end gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onViewProductDetail(p)}
                            title="Voir les détails"
                            className="p-2 rounded-xl bg-gray-100 hover:bg-purple-100 text-gray-600 hover:text-purple-700 transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {!isSold && !isReserved && (
                            isActive ? (
                              <button
                                type="button"
                                onClick={() => onSetProductStatus(p.id, 'INACTIVE')}
                                title="Masquer du site"
                                className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Masquer</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSetProductStatus(p.id, 'ACTIVE')}
                                title="Mettre en ligne"
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <CheckCircle className="w-3.5 h-3.5" />
                                <span>Valider</span>
                              </button>
                            )
                          )}

                          <button
                            type="button"
                            onClick={() => onDeleteProduct(p.id)}
                            title="Supprimer définitivement"
                            className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
