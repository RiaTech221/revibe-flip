/**
 * Contexte du Panier d'Achat ReVibe FliP
 * 
 * Gère l'état réactif du panier d'achat dans l'application :
 *  * - Liste des articles sélectionnés avec validation de disponibilité
 *  * - Fonctions d'ajout, retrait, vidage et calcul des sous-totaux
 *  * - Contrôle d'ouverture/fermeture du tiroir latéral panier (CartDrawer)
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Product } from '../types';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { cartApi } from '../services/api';

/**
 * Représente un article individuel dans le panier de sélection.
 * En seconde main C2C, chaque pièce est unique : la quantité est strictement égale à 1.
 */
export interface CartItem {
  product: Product;
  quantity: 1; // Toujours 1 en seconde main
}

/**
 * État de la modale de conflit de vendeur.
 * Déclenchée si l'acheteur tente d'ajouter un article d'un vendeur B alors que son panier contient des articles du vendeur A.
 */
export interface ConflictModalState {
  isOpen: boolean;
  existingSellerName: string;
  pendingProduct: Product | null;
}

/** État du toast de confirmation après ajout au panier */
export interface CartToastState {
  visible: boolean;
  productTitle: string;
}

/**
 * Contrat du Contexte Panier ReVibe FliP.
 * Garantit l'intégrité de la règle mono-vendeur et le calcul dynamique des frais de séquestre (1%).
 */
interface CartContextType {
  items: CartItem[];
  sellerId: number | null;
  sellerName: string | null;
  isOpen: boolean;
  conflictModal: ConflictModalState;
  cartToast: CartToastState | null;
  hideToast: () => void;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
  addToCart: (product: Product, forceReplace?: boolean) => Promise<boolean>;
  removeFromCart: (productId: number) => Promise<void>;
  clearCart: () => Promise<void>;
  confirmReplaceSeller: () => Promise<void>;
  cancelReplaceSeller: () => void;
  totalCount: number;
  subtotal: number;
  validationFee: number;
  hasUnavailableItems: boolean;
  refreshCart: () => Promise<void>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('revibe_cart_items');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [sellerId, setSellerId] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem('revibe_cart_seller_id');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [sellerName, setSellerName] = useState<string | null>(() => {
    try {
      return localStorage.getItem('revibe_cart_seller_name') || null;
    } catch {
      return null;
    }
  });

  const [isOpen, setIsOpen] = useState(false);
  const [cartToast, setCartToast] = useState<CartToastState | null>(null);
  const [conflictModal, setConflictModal] = useState<ConflictModalState>({
    isOpen: false,
    existingSellerName: '',
    pendingProduct: null,
  });

  const hideToast = useCallback(() => setCartToast(null), []);

  useEffect(() => {
    if (cartToast?.visible) {
      const timer = setTimeout(() => {
        setCartToast(null);
      }, 4500);
      return () => clearTimeout(timer);
    }
  }, [cartToast]);

  // Sauvegarde locale pour invité / hors ligne
  useEffect(() => {
    try {
      if (items.length > 0) {
        localStorage.setItem('revibe_cart_items', JSON.stringify(items));
      } else {
        localStorage.removeItem('revibe_cart_items');
      }
      if (sellerId !== null) {
        localStorage.setItem('revibe_cart_seller_id', JSON.stringify(sellerId));
      } else {
        localStorage.removeItem('revibe_cart_seller_id');
      }
      if (sellerName) {
        localStorage.setItem('revibe_cart_seller_name', sellerName);
      } else {
        localStorage.removeItem('revibe_cart_seller_name');
      }
    } catch (e) {
      console.error('Erreur sauvegarde panier local', e);
    }
  }, [items, sellerId, sellerName]);

  // Vide l'état du panier uniquement sur déconnexion explicite (pas sur échec de refresh initial)
  useEffect(() => {
    const handleExplicitLogout = () => {
      setItems([]);
      setSellerId(null);
      setSellerName(null);
      setIsOpen(false);
      setCartToast(null);
      setConflictModal({ isOpen: false, existingSellerName: '', pendingProduct: null });
    };
    window.addEventListener('revibe:explicit-logout', handleExplicitLogout);
    return () => window.removeEventListener('revibe:explicit-logout', handleExplicitLogout);
  }, []);

  const applyServerCart = useCallback((cartData: any) => {
    const serverItems = cartData?.items || [];
    setSellerId(cartData?.sellerId ?? null);
    setSellerName(cartData?.sellerName ?? null);
    const mappedItems: CartItem[] = serverItems.map((i: any) => ({
      product: {
        id: i.productId,
        title: i.title || i.productTitle || 'Article de mode',
        price: Number(i.price),
        primaryImage: i.imageUrl || i.primaryImage || '',
        images: [i.imageUrl || i.primaryImage || ''],
        status:
          i.available === false
            ? i.status && i.status !== 'ACTIVE'
              ? i.status
              : 'RESERVED'
            : i.status || 'ACTIVE',
        conditionLabel: i.conditionLabel || 'Très bon état',
        seller: {
          id: cartData.sellerId || i.sellerId,
          fullName: cartData.sellerName || i.sellerName || 'Vendeur ReVibe',
          isVerified: false,
          rating: 0,
          reviewCount: 0,
          trustScore: 0,
        },
      } as unknown as Product,
      quantity: 1,
    }));
    setItems(mappedItems);
  }, []);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await cartApi.getCart();
      if (res.data?.data) {
        const cartData = res.data.data;
        const serverItems = cartData.items || [];
        if (serverItems.length === 0) {
          // Si l'utilisateur avait ajouté des articles avant de se connecter, les pousser vers le serveur
          let guestItems: CartItem[] = [];
          try {
            const saved = localStorage.getItem('revibe_cart_items');
            guestItems = saved ? JSON.parse(saved) : [];
          } catch {
            guestItems = [];
          }
          if (guestItems.length > 0) {
            let lastCartData = cartData;
            for (const gi of guestItems) {
              if (!gi?.product?.id) continue;
              try {
                const addRes = await cartApi.addToCart(gi.product.id, false);
                if (addRes.data?.data) {
                  lastCartData = addRes.data.data;
                }
              } catch {
                // Ignorer les articles devenus indisponibles ou d'un autre vendeur
              }
            }
            applyServerCart(lastCartData);
            return;
          }
        }
        applyServerCart(cartData);
      }
    } catch (err) {
      console.error('Erreur rafraîchissement panier serveur', err);
    }
  }, [isAuthenticated, applyServerCart]);

  // Synchronisation avec le serveur à la connexion
  useEffect(() => {
    if (isAuthenticated) {
      refreshCart();
    }
  }, [isAuthenticated, refreshCart]);

  const openCart = () => setIsOpen(true);
  const closeCart = () => setIsOpen(false);
  const toggleCart = () => setIsOpen((prev) => !prev);

  const addToCart = async (product: Product, forceReplace = false): Promise<boolean> => {
    // 1. Vérification : l'acheteur ne peut pas ajouter ses propres articles
    if (user && product.seller?.id && Number(user.id) === Number(product.seller.id)) {
      showToast(
        'Vous ne pouvez pas ajouter vos propres articles à votre panier.',
        'warning',
        'Action impossible'
      );
      return false;
    }

    // 2. Vérification statut ACTIVE
    if (product.status && product.status !== 'ACTIVE') {
      showToast("Cet article n'est plus disponible à l'achat.", 'warning', 'Article indisponible');
      return false;
    }

    // 3. Vérification acheteur suspendu
    if (user?.isSuspended) {
      showToast(
        'Votre compte est actuellement suspendu. Vous ne pouvez pas utiliser le panier.',
        'danger',
        'Compte suspendu'
      );
      return false;
    }

    const itemSellerId = product.seller?.id ? Number(product.seller.id) : null;
    const itemSellerName = product.seller?.fullName || 'Ce vendeur';

    // 4. Règle seconde main : rejet doublon (quantité = 1 stricte)
    const alreadyInCart = items.some((item) => item.product.id === product.id);
    if (alreadyInCart && !forceReplace) {
      setCartToast({ visible: true, productTitle: `${product.title} (déjà dans votre sélection)` });
      return false;
    }

    // 5. Règle mono-vendeur : alerter avant de remplacer un panier d'un autre vendeur
    if (
      !forceReplace &&
      items.length > 0 &&
      sellerId !== null &&
      itemSellerId !== null &&
      Number(sellerId) !== Number(itemSellerId)
    ) {
      setConflictModal({
        isOpen: true,
        existingSellerName: sellerName || 'un autre vendeur',
        pendingProduct: product,
      });
      return false;
    }

    if (isAuthenticated) {
      try {
        const res = await cartApi.addToCart(product.id, forceReplace);
        if (res.data?.data) {
          applyServerCart(res.data.data);
        }
        setCartToast({ visible: true, productTitle: product.title });
        return true;
      } catch (err: any) {
        const status = err?.response?.status;
        const data = err?.response?.data;
        if (status === 409) {
          setConflictModal({
            isOpen: true,
            existingSellerName: data?.data?.existingSellerName || sellerName || 'un autre vendeur',
            pendingProduct: product,
          });
          return false;
        }
        showToast(
          data?.message || "Impossible d'ajouter cet article au panier.",
          'warning',
          'Panier'
        );
        return false;
      }
    }

    // Mode invité (non connecté) : stockage local
    const updatedItems: CartItem[] = forceReplace
      ? [{ product, quantity: 1 }]
      : [...items, { product, quantity: 1 }];
    setItems(updatedItems);
    setSellerId(itemSellerId);
    setSellerName(itemSellerName);
    setCartToast({ visible: true, productTitle: product.title });
    return true;
  };

  const removeFromCart = async (productId: number) => {
    const updated = items.filter((item) => item.product.id !== productId);
    setItems(updated);
    if (updated.length === 0) {
      setSellerId(null);
      setSellerName(null);
    }

    if (isAuthenticated) {
      try {
        await cartApi.removeFromCart(productId);
        await refreshCart();
      } catch (e) {
        console.error(e);
      }
    }
  };

  const clearCart = async () => {
    setItems([]);
    setSellerId(null);
    setSellerName(null);

    if (isAuthenticated) {
      try {
        await cartApi.clearCart();
        await refreshCart();
      } catch (e) {
        console.error(e);
      }
    }
  };

  const confirmReplaceSeller = async () => {
    if (!conflictModal.pendingProduct) return;
    const prod = conflictModal.pendingProduct;
    setConflictModal({ isOpen: false, existingSellerName: '', pendingProduct: null });
    await addToCart(prod, true);
  };

  const cancelReplaceSeller = () => {
    setConflictModal({ isOpen: false, existingSellerName: '', pendingProduct: null });
  };

  const totalCount = items.length;
  const subtotal = items.reduce((sum, item) => sum + (Number(item.product.price) || 0), 0);
  const validationFee = Math.round(subtotal * 0.01);
  const hasUnavailableItems = items.some((i) => i.product.status && i.product.status !== 'ACTIVE');

  return (
    <CartContext.Provider
      value={{
        items,
        sellerId,
        sellerName,
        isOpen,
        conflictModal,
        cartToast,
        hideToast,
        openCart,
        closeCart,
        toggleCart,
        addToCart,
        removeFromCart,
        clearCart,
        confirmReplaceSeller,
        cancelReplaceSeller,
        totalCount,
        subtotal,
        validationFee,
        hasUnavailableItems,
        refreshCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
