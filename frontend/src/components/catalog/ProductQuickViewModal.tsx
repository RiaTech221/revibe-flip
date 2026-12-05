import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CreditCard,
  MessageSquare,
  ShoppingBag,
  MapPin,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { Product } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { chatApi } from '../../services/api';
import { formatImageUrl } from '../../utils/imageUrl';
import { Modal } from '../common/Modal';
import {
  getProductDiscountPercent,
  isProductAvailableForPurchase,
} from '../../utils/catalogSearchHelpers';

interface ProductQuickViewModalProps {
  product: Product | null;
  onClose: () => void;
}

/**
 * Modale d'aperçu rapide d'un article depuis le catalogue (sans quitter la liste).
 * La fiche complète reste accessible sur /product/:id.
 */
export const ProductQuickViewModal: React.FC<ProductQuickViewModalProps> = ({
  product,
  onClose,
}) => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { addToCart } = useCart();
  const [activeIndex, setActiveIndex] = useState(0);
  const [chatLoading, setChatLoading] = useState(false);

  useEffect(() => {
    setActiveIndex(0);
  }, [product?.id]);

  if (!product) return null;

  const images =
    product.images && product.images.length > 0
      ? product.images
      : product.primaryImage
      ? [product.primaryImage]
      : ['/placeholder-product.svg'];
  const currentImg = formatImageUrl(images[activeIndex] || images[0]) || '/placeholder-product.svg';
  const isOwner = user?.id === product.seller?.id;
  const available = isProductAvailableForPurchase(product.status);
  const discount = getProductDiscountPercent(product.price, product.originalPrice);

  const formatPrice = (amount: number) =>
    new Intl.NumberFormat('fr-FR').format(amount) + ' FCFA';

  const handleBuy = () => {
    onClose();
    if (!isAuthenticated) {
      navigate(`/login?redirect=${encodeURIComponent(`/checkout/${product.id}`)}`);
      return;
    }
    navigate(`/checkout/${product.id}`);
  };

  const handleChat = async () => {
    if (!isAuthenticated) {
      onClose();
      navigate(`/login?redirect=${encodeURIComponent(`/product/${product.id}`)}`);
      return;
    }
    setChatLoading(true);
    try {
      const res = await chatApi.startConversation({
        productId: product.id,
        initialMessage: 'Je suis intéressé',
      });
      onClose();
      navigate(`/messages?conversationId=${res.data.data.id}`);
    } catch {
      onClose();
      navigate(`/messages?productId=${product.id}`);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(product)}
      onClose={onClose}
      title={product.title}
      subtitle={product.categoryName || 'Aperçu rapide'}
      maxWidthClassName="max-w-2xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to={`/product/${product.id}`}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 hover:text-purple-900"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Voir la fiche complète</span>
          </Link>

          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
            <ShieldCheck className="w-3.5 h-3.5" />
            Paiement protégé sous séquestre
          </span>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
        <div className="sm:col-span-6 space-y-2.5">
          <div className="relative aspect-[4/5] rounded-2xl overflow-hidden bg-slate-100 border border-slate-100">
            <img
              src={currentImg}
              alt={product.title}
              className="w-full h-full object-cover"
            />
            {discount && (
              <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                -{discount} %
              </span>
            )}
          </div>

          {images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-0.5">
              {images.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`w-12 h-12 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
                    idx === activeIndex ? 'border-purple-700' : 'border-slate-200 opacity-75'
                  }`}
                >
                  <img
                    src={formatImageUrl(img) || img}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="sm:col-span-6 space-y-4 text-xs">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-black text-purple-700">
                {formatPrice(product.price)}
              </span>
              {product.originalPrice && product.originalPrice > product.price && (
                <span className="text-xs text-slate-400 line-through font-semibold">
                  {formatPrice(product.originalPrice)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2 text-[11px] text-slate-600">
              {product.conditionLabel && (
                <span className="px-2 py-0.5 rounded-md bg-slate-100 font-semibold">
                  {product.conditionLabel}
                </span>
              )}
              {product.size && (
                <span className="px-2 py-0.5 rounded-md bg-slate-100 font-semibold">
                  Taille {product.size}
                </span>
              )}
              {product.brand && (
                <span className="px-2 py-0.5 rounded-md bg-slate-100 font-semibold">
                  {product.brand}
                </span>
              )}
              {product.locationCity && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 font-semibold">
                  <MapPin className="w-3 h-3" />
                  {product.locationCity}
                </span>
              )}
            </div>
          </div>

          {!isOwner && available ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleBuy}
                className="w-full py-3 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-black text-xs inline-flex items-center justify-center gap-2 shadow-md shadow-purple-700/20 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>Acheter</span>
              </button>

              <button
                type="button"
                onClick={handleChat}
                disabled={chatLoading}
                className="w-full py-2.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <MessageSquare className="w-4 h-4 text-purple-700" />
                <span>{chatLoading ? 'Ouverture...' : 'Discuter avec le vendeur'}</span>
              </button>

              <button
                type="button"
                onClick={() => addToCart(product)}
                className="w-full py-2.5 rounded-2xl bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Ajouter au panier</span>
              </button>
            </div>
          ) : !available ? (
            <div className="p-3 rounded-xl bg-slate-100 text-slate-600 font-bold text-center">
              Cet article n'est plus disponible
            </div>
          ) : null}

          {product.description && (
            <p className="text-slate-600 leading-relaxed line-clamp-4">{product.description}</p>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default ProductQuickViewModal;
