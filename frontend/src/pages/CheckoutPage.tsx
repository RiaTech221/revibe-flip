/**
 * Page de Validation de Commande et Paiement Séquestre ReVibe FliP
 *
 * Charge l'article cible sur /checkout/:productId puis ouvre la modale
 * de tunnel par étapes (Livraison -> Paiement -> Confirmation).
 */

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { productApi } from '../services/api';
import { Product } from '../types';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import { featureBlocked } from '../utils/platformStatus';
import { AlertCircle, ChevronLeft } from 'lucide-react';
import { CheckoutFlowModal } from '../components/checkout/CheckoutFlowModal';

interface CheckoutPageProps {
  mode?: 'single' | 'cart';
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({ mode = 'single' }) => {
  const { productId } = useParams<{ productId: string }>();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { items: cartItems, refreshCart, hasUnavailableItems } = useCart();
  const { status: platformStatus } = usePlatformStatus();
  const paymentDisabled = featureBlocked(platformStatus, 'PAYMENT');

  const isCartMode = mode === 'cart' || productId === 'cart';
  const [product, setProduct] = useState<Product | null>(null);
  const [snapshotCartProducts, setSnapshotCartProducts] = useState<Product[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isCartMode || loading || snapshotCartProducts !== null) return;
    if (cartItems.length > 0 && !hasUnavailableItems) {
      setSnapshotCartProducts(cartItems.map((i) => i.product));
    }
  }, [isCartMode, loading, cartItems, hasUnavailableItems, snapshotCartProducts]);

  useEffect(() => {
    if (!isAuthenticated) {
      const target = isCartMode ? '/checkout/cart' : `/checkout/${productId || ''}`;
      navigate(`/login?redirect=${encodeURIComponent(target)}`);
      return;
    }

    if (isCartMode) {
      setLoading(true);
      refreshCart().finally(() => setLoading(false));
      return;
    }

    if (!productId) {
      setLoading(false);
      return;
    }

    const numId = Number(productId);
    if (!Number.isFinite(numId) || numId <= 0) {
      setProduct(null);
      setLoading(false);
      return;
    }

    productApi
      .getById(numId)
      .then((res) => {
        if (res.data?.data) {
          setProduct(res.data.data);
        }
      })
      .catch(() => {
        setProduct(null);
      })
      .finally(() => setLoading(false));
  }, [productId, isCartMode, isAuthenticated, navigate, refreshCart]);

  const handleCloseModal = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (product) {
      navigate(`/product/${product.id}`);
    } else {
      navigate('/catalog');
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-3">
        <div className="w-10 h-10 border-3 border-purple-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold text-gray-500">Chargement de votre commande sécurisée...</p>
      </div>
    );
  }

  if (isCartMode) {
    const cartProducts = snapshotCartProducts ?? cartItems.map((i) => i.product);
    if (cartProducts.length === 0 || (!snapshotCartProducts && hasUnavailableItems)) {
      return (
        <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-black text-gray-900">
            {cartProducts.length === 0 ? 'Votre panier est vide' : 'Articles indisponibles dans le panier'}
          </h2>
          <p className="text-xs text-gray-500">
            {cartProducts.length === 0
              ? 'Ajoutez un ou plusieurs articles avant de valider votre commande.'
              : 'Certains articles de votre panier ne sont plus disponibles. Retirez-les depuis le panier pour continuer.'}
          </p>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold shadow-md shadow-purple-700/20 transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Explorer les articles</span>
          </Link>
        </div>
      );
    }

    if (paymentDisabled) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-black text-gray-900">Paiements temporairement indisponibles</h2>
          <p className="text-xs text-gray-600 max-w-md">
            Les paiements et créations de commande sont temporairement indisponibles. Veuillez réessayer plus tard.
          </p>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold shadow-md shadow-purple-700/20 transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Retour au catalogue</span>
          </Link>
        </div>
      );
    }

    return (
      <div className="min-h-[60vh] bg-slate-50/70">
        <CheckoutFlowModal isOpen={true} onClose={handleCloseModal} cartProducts={cartProducts} />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-black text-gray-900">Article indisponible</h2>
        <p className="text-xs text-gray-500">Cet article n'est plus en vente ou a déjà été réservé.</p>
        <Link
          to="/catalog"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold shadow-md shadow-purple-700/20 transition-all"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Explorer les autres articles</span>
        </Link>
      </div>
    );
  }

  if (paymentDisabled) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-black text-gray-900">Paiements temporairement indisponibles</h2>
        <p className="text-xs text-gray-600 max-w-md">
          Les paiements et créations de commande sont temporairement indisponibles. Veuillez réessayer plus tard.
        </p>
        <Link
          to="/catalog"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold shadow-md shadow-purple-700/20 transition-all"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Retour au catalogue</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-[60vh] bg-slate-50/70">
      <CheckoutFlowModal isOpen={true} onClose={handleCloseModal} product={product} />
    </div>
  );
};
