/**
 * Modale d'Action Administration : ProductDetailModal
 * 
 * Permet aux modérateurs et administrateurs d'exécuter des actions ciblées (ProductDetailModal).
 */

import React from 'react';
import { createPortal } from 'react-dom';
import { X, ShoppingBag, Eye, MapPin, Tag } from 'lucide-react';
import { Product } from '../../../types';
import { useModalDismiss } from '../../../hooks/useModalDismiss';

interface ProductDetailModalProps {
  productDetail: Product | null;
  onClose: () => void;
  onDeleteProduct: (id: number) => void;
  onProductStatus: (id: number, newStatus: string) => void;
  formatPrice: (price?: number | null) => string;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  productDetail,
  onClose,
  onDeleteProduct,
  onProductStatus,
  formatPrice,
}) => {
  useModalDismiss(Boolean(productDetail), onClose);
  if (!productDetail || typeof document === 'undefined') return null;

  const imageUrl =
    productDetail.primaryImage ||
    (productDetail.images && productDetail.images.length > 0 ? productDetail.images[0] : null);

  const isLockedStatus = productDetail.status === 'SOLD' || productDetail.status === 'RESERVED';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-7 border border-gray-150 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-150 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-base font-black text-gray-900 truncate">
              Détail de l&apos;Annonce {productDetail.id}
            </h3>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                productDetail.status === 'ACTIVE'
                  ? 'bg-emerald-100 text-emerald-800'
                  : productDetail.status === 'SOLD'
                  ? 'bg-slate-800 text-white'
                  : productDetail.status === 'RESERVED'
                  ? 'bg-purple-100 text-purple-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {productDetail.status === 'ACTIVE'
                ? 'En ligne'
                : productDetail.status === 'SOLD'
                ? 'Vendu'
                : productDetail.status === 'RESERVED'
                ? 'Réservé'
                : 'Masqué'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 text-gray-400 hover:text-gray-700 rounded-xl hover:bg-gray-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-4 items-start">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={productDetail.title}
              className="w-24 h-24 rounded-2xl object-cover border border-gray-200 shadow-sm shrink-0"
            />
          ) : (
            <div className="w-24 h-24 rounded-2xl bg-purple-50 text-purple-400 border border-purple-100 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-8 h-8" />
            </div>
          )}
          <div className="space-y-1.5 text-xs min-w-0 flex-1">
            <h4 className="font-black text-sm text-gray-900">{productDetail.title}</h4>
            <div className="flex items-baseline gap-2">
              <p className="text-purple-700 font-black text-base">
                {formatPrice(productDetail.price)}
              </p>
              {productDetail.originalPrice && productDetail.originalPrice > productDetail.price && (
                <span className="text-gray-400 line-through text-xs">
                  {formatPrice(productDetail.originalPrice)}
                </span>
              )}
            </div>
            <p className="text-gray-600">
              Vendeur : <strong className="text-gray-900">{productDetail.seller?.fullName || 'Vendeur'}</strong>
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-gray-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-gray-400" />
                {productDetail.locationCity || 'Dakar'}
              </span>
              {productDetail.categoryName && (
                <span className="inline-flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5 text-gray-400" />
                  {productDetail.categoryName}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5 text-gray-400" />
                {productDetail.viewCount ?? 0} vues
              </span>
            </div>
          </div>
        </div>

        {/* Caractéristiques rapides */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-150">
            <span className="text-[10px] text-gray-400 font-bold uppercase block">État</span>
            <span className="font-bold text-gray-800">
              {productDetail.conditionLabel || productDetail.condition}
            </span>
          </div>
          <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-150">
            <span className="text-[10px] text-gray-400 font-bold uppercase block">Marque</span>
            <span className="font-bold text-gray-800">{productDetail.brand || '-'}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-150">
            <span className="text-[10px] text-gray-400 font-bold uppercase block">Taille</span>
            <span className="font-bold text-gray-800">{productDetail.size || '-'}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-150">
            <span className="text-[10px] text-gray-400 font-bold uppercase block">Couleur</span>
            <span className="font-bold text-gray-800">{productDetail.color || '-'}</span>
          </div>
        </div>

        <div className="p-3.5 bg-gray-50 rounded-2xl text-xs text-gray-600 leading-relaxed max-h-32 overflow-y-auto border border-gray-100">
          {productDetail.description || 'Aucune description fournie.'}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-gray-150">
          <button
            type="button"
            onClick={() => onDeleteProduct(productDetail.id)}
            className="px-4 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
          >
            Supprimer définitivement
          </button>

          {!isLockedStatus && (
            <button
              type="button"
              onClick={() =>
                onProductStatus(
                  productDetail.id,
                  productDetail.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
                )
              }
              className="px-4 py-2 rounded-xl text-xs font-bold bg-purple-700 text-white hover:bg-purple-800 cursor-pointer"
            >
              {productDetail.status === 'ACTIVE' ? 'Masquer du site' : 'Mettre en ligne'}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
