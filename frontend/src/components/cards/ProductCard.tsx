/**
 * Composant Carte Réutilisable : ProductCard
 * 
 * Élément graphique d'affichage de données sous forme de carte interactive (ProductCard).
 */

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '../../types';
import { useCart } from '../../context/CartContext';
import { formatImageUrl } from '../../utils/imageUrl';
import { getProductDiscountPercent } from '../../utils/catalogSearchHelpers';
import { Heart, Plus, Check, Eye } from 'lucide-react';

interface ProductCardProps {
  product: Product;
  onQuickView?: (product: Product) => void;
}

/**
 * Carte produit seconde main photo-first (Ratio 3:4, prix en FCFA, aperçu rapide, panier et like).
 */
export const ProductCard: React.FC<ProductCardProps> = ({ product, onQuickView }) => {
  const { addToCart } = useCart();
  const [isLiked, setIsLiked] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const formatPrice = (amount: number) => {
    return new Intl.NumberFormat('fr-FR').format(amount) + ' FCFA';
  };

  const rawImageSrc =
    product.primaryImage ||
    (product.images && product.images.length > 0
      ? product.images[0]
      : '/placeholder-product.svg');
  const imageSrc = formatImageUrl(rawImageSrc) || rawImageSrc;
  const discount = getProductDiscountPercent(product.price, product.originalPrice);

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    addToCart(product);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  const handleToggleLike = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsLiked(!isLiked);
  };

  // Tag d'état épuré pour la seconde main
  const conditionShort = product.conditionLabel
    ? product.conditionLabel.replace('avec étiquette', '')
    : null;

  return (
    <div className="group flex flex-col justify-between bg-white rounded-2xl overflow-hidden border border-slate-200/80 hover:border-purple-300 hover:shadow-lg transition-all duration-300">
      {/* 1. PHOTO DE L'ARTICLE DE SECONDE MAIN (ÉPURÉE, RATIO 3:4) */}
      <Link
        to={`/product/${product.id}`}
        className="relative block w-full aspect-[3/4] overflow-hidden bg-slate-50"
      >
        <img
          src={imageSrc}
          alt={product.title}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-104"
        />

        {/* Badges discrets en haut à gauche */}
        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1 items-start">
          {discount && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white shadow-2xs">
              -{discount} %
            </span>
          )}
          {product.locationCity && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/90 backdrop-blur-xs text-slate-800 shadow-2xs">
              {product.locationCity}
            </span>
          )}
          {conditionShort && (
            <span className="hidden sm:block px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-900/75 backdrop-blur-xs text-white">
              {conditionShort}
            </span>
          )}
        </div>

        {/* État en bas à gauche sur mobile, comme l'app native */}
        {conditionShort && (
          <span className="sm:hidden absolute bottom-2 left-2 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-900/80 text-white">
            {conditionShort}
          </span>
        )}

        {/* Bouton Like Flottant Minimaliste */}
        <button
          type="button"
          onClick={handleToggleLike}
          aria-label={isLiked ? "Retirer des favoris" : "Ajouter aux favoris"}
          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
            isLiked
              ? 'bg-rose-50 text-rose-500 scale-105'
              : 'bg-white/80 hover:bg-white text-slate-600 hover:text-slate-900 shadow-2xs'
          }`}
        >
          <Heart className={`w-4 h-4 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
        </button>

        {/* Actions rapides en bas de photo : Aperçu (modale) + Panier */}
        <div className="absolute bottom-2.5 inset-x-2.5 flex items-center justify-between gap-2">
          {onQuickView ? (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onQuickView(product);
              }}
              aria-label={`Aperçu rapide de ${product.title}`}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/92 hover:bg-white text-slate-800 hover:text-purple-700 text-[11px] font-bold shadow-md transition-all cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Aperçu</span>
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={handleAdd}
            aria-label="Ajouter au panier"
            className={`ml-auto w-9 h-9 rounded-full flex items-center justify-center transition-all shadow-md cursor-pointer ${
              justAdded
                ? 'bg-emerald-600 text-white scale-105'
                : 'bg-purple-700 hover:bg-purple-800 text-white hover:scale-105'
            }`}
          >
            {justAdded ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          </button>
        </div>
      </Link>

      {/* 2. DÉTAILS DE L'ARTICLE (ÉPURÉS, AUCUN BRUIT) */}
      <div className="p-3 sm:p-3.5 flex flex-col justify-between flex-1">
        <Link to={`/product/${product.id}`} className="block group-hover:text-purple-700 transition-colors">
          <div className="flex items-center justify-between gap-1 text-[11px] text-slate-400 mb-0.5">
            <span className="font-semibold truncate uppercase tracking-wider text-slate-500">
              {product.brand || 'Sans marque'}
            </span>
            {product.size && (
              <span className="font-bold text-slate-600 shrink-0 bg-slate-100 px-1.5 py-0.2 rounded">
                {product.size}
              </span>
            )}
          </div>
          <h3 className="font-medium text-xs sm:text-sm text-slate-900 truncate">
            {product.title}
          </h3>
        </Link>

        {/* Prix FCFA net & Économie */}
        <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-baseline justify-between">
          <div className="flex items-baseline gap-1.5">
            <span className="font-black text-sm sm:text-base text-purple-700">
              {formatPrice(product.price)}
            </span>
            {product.originalPrice && product.originalPrice > product.price && (
              <span className="text-[11px] text-slate-400 line-through">
                {formatPrice(product.originalPrice)}
              </span>
            )}
          </div>

          <div className="hidden sm:block text-[10px] text-slate-400 truncate max-w-[80px]">
            {product.seller?.fullName || 'Vendeur'}
          </div>
        </div>
      </div>
    </div>
  );
};
