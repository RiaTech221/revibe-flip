/**
 * Contexte du Panier d'Achat ReVibe FliP Mobile
 *
 * Port du CartContext web :
 *  * - Panier invité persisté en localStore (expo-file-system)
 *  * - Sync serveur /api/cart quand l'utilisateur est authentifié
 *  * - Règles : quantité = 1 (pièce unique), pas ses propres articles,
 *    statut ACTIVE requis, acheteur non suspendu
 *  * - Toast de feedback (ajout, doublon, erreurs)
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Product } from '../types';
import { useAuth } from './AuthContext';
import { cartService } from '../services/cartService';
import { localStore } from '../utils/storage';

export interface CartItem {
  product: Product;
  quantity: 1;
}

export interface CartToast {
  type: 'success' | 'info' | 'warning' | 'danger';
  message: string;
  title?: string;
}

interface CartContextType {
  items: CartItem[];
  sellerId: number | null;
  sellerName: string | null;
  toast: CartToast | null;
  hideToast: () => void;
  addToCart: (product: Product) => Promise<boolean>;
  removeFromCart: (productId: number) => Promise<void>;
  clearCart: () => Promise<void>;
  totalCount: number;
  subtotal: number;
  validationFee: number;
  hasUnavailableItems: boolean;
  refreshCart: () => Promise<void>;
  hydrated: boolean;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const STORAGE_KEYS = {
  items: 'revibe_cart_items',
  sellerId: 'revibe_cart_seller_id',
  sellerName: 'revibe_cart_seller_name',
} as const;

export const CartProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();

  const [items, setItems] = useState<CartItem[]>([]);
  const [sellerId, setSellerId] = useState<number | null>(null);
  const [sellerName, setSellerName] = useState<string | null>(null);
  const [toast, setToast] = useState<CartToast | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const wasAuthenticated = useRef(false);

  const showToast = useCallback((type: CartToast['type'], message: string, title?: string) => {
    setToast({ type, message, title });
  }, []);

  const hideToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Hydratation depuis le stockage local au démarrage
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [savedItems, savedSellerId, savedSellerName] = await Promise.all([
        localStore.getItem<CartItem[]>(STORAGE_KEYS.items),
        localStore.getItem<number | null>(STORAGE_KEYS.sellerId),
        localStore.getItem<string | null>(STORAGE_KEYS.sellerName),
      ]);
      if (cancelled) return;
      if (Array.isArray(savedItems)) setItems(savedItems);
      if (savedSellerId != null) setSellerId(savedSellerId);
      if (savedSellerName) setSellerName(savedSellerName);
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persistance locale à chaque changement
  useEffect(() => {
    if (!hydrated) return;
    if (items.length > 0) {
      localStore.setItem(STORAGE_KEYS.items, items);
    } else {
      localStore.removeItem(STORAGE_KEYS.items);
    }
    if (sellerId !== null) {
      localStore.setItem(STORAGE_KEYS.sellerId, sellerId);
    } else {
      localStore.removeItem(STORAGE_KEYS.sellerId);
    }
    if (sellerName) {
      localStore.setItem(STORAGE_KEYS.sellerName, sellerName);
    } else {
      localStore.removeItem(STORAGE_KEYS.sellerName);
    }
  }, [items, sellerId, sellerName, hydrated]);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await cartService.getCart();
      const cartData = res.data?.data;
      if (!cartData) return;
      if (cartData.sellerId) setSellerId(cartData.sellerId);
      if (cartData.sellerName) setSellerName(cartData.sellerName);
      const serverItems = cartData.items || [];
      if (serverItems.length > 0) {
        const mappedItems: CartItem[] = serverItems.map((i: any) => ({
          product: {
            id: i.productId,
            title: i.title || i.productTitle || 'Article de mode',
            price: Number(i.price),
            primaryImage: i.imageUrl || i.primaryImage || '',
            images: [i.imageUrl || i.primaryImage || ''],
            status: i.status || (i.available ? 'ACTIVE' : 'SOLD'),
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
      }
    } catch (err) {
      console.warn('Erreur rafraîchissement panier serveur', err);
    }
  }, [isAuthenticated]);

  // Sync serveur à la connexion ; purge locale à la déconnexion
  useEffect(() => {
    if (isAuthenticated && !wasAuthenticated.current) {
      refreshCart();
    }
    if (!isAuthenticated && wasAuthenticated.current) {
      setItems([]);
      setSellerId(null);
      setSellerName(null);
      localStore.removeItem(STORAGE_KEYS.items);
      localStore.removeItem(STORAGE_KEYS.sellerId);
      localStore.removeItem(STORAGE_KEYS.sellerName);
    }
    wasAuthenticated.current = isAuthenticated;
  }, [isAuthenticated, refreshCart]);

  const addToCart = useCallback(
    async (product: Product): Promise<boolean> => {
      if (user && product.seller?.id && Number(user.id) === Number(product.seller.id)) {
        showToast('warning', 'Vous ne pouvez pas ajouter vos propres articles à votre panier.', 'Action impossible');
        return false;
      }
      if (product.status && product.status !== 'ACTIVE') {
        showToast('warning', "Cet article n'est plus disponible à l'achat.", 'Article indisponible');
        return false;
      }
      if (user?.isSuspended) {
        showToast('danger', 'Votre compte est actuellement suspendu.', 'Compte suspendu');
        return false;
      }

      const alreadyInCart = items.some((item) => item.product.id === product.id);
      if (alreadyInCart) {
        showToast('info', `${product.title} (déjà dans votre sélection)`);
        return false;
      }

      const itemSellerId = product.seller?.id ? Number(product.seller.id) : null;
      const itemSellerName = product.seller?.fullName || 'Ce vendeur';

      setItems((current) => [...current, { product, quantity: 1 }]);
      setSellerId(itemSellerId);
      setSellerName(itemSellerName);

      if (isAuthenticated) {
        try {
          await cartService.addToCart(product.id, false);
        } catch (err) {
          console.warn('Sync panier backend ignorée (mode autonome):', err);
        }
      }

      showToast('success', product.title, 'Ajouté au panier');
      return true;
    },
    [items, isAuthenticated, user, showToast]
  );

  const removeFromCart = useCallback(
    async (productId: number) => {
      setItems((current) => {
        const updated = current.filter((item) => item.product.id !== productId);
        if (updated.length === 0) {
          setSellerId(null);
          setSellerName(null);
        }
        return updated;
      });

      if (isAuthenticated) {
        try {
          await cartService.removeFromCart(productId);
          await refreshCart();
        } catch (e) {
          console.warn('Suppression panier serveur échouée', e);
        }
      }
    },
    [isAuthenticated, refreshCart]
  );

  const clearCart = useCallback(async () => {
    setItems([]);
    setSellerId(null);
    setSellerName(null);

    if (isAuthenticated) {
      try {
        await cartService.clearCart();
        await refreshCart();
      } catch (e) {
        console.warn('Vidage panier serveur échoué', e);
      }
    }
  }, [isAuthenticated, refreshCart]);

  const value = useMemo<CartContextType>(
    () => ({
      items,
      sellerId,
      sellerName,
      toast,
      hideToast,
      addToCart,
      removeFromCart,
      clearCart,
      totalCount: items.length,
      subtotal: items.reduce((sum, item) => sum + (Number(item.product.price) || 0), 0),
      validationFee: Math.round(items.reduce((sum, item) => sum + (Number(item.product.price) || 0), 0) * 0.01),
      hasUnavailableItems: items.some(
        (i) => i.product.status && i.product.status !== 'ACTIVE'
      ),
      refreshCart,
      hydrated,
    }),
    [items, sellerId, sellerName, toast, hideToast, addToCart, removeFromCart, clearCart, refreshCart, hydrated]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart doit être utilisé dans CartProvider.');
  return context;
};
