/**
 * Utilitaires purs pour l'Espace Vendeur Mobile (Offres directes et Suivi des ventes).
 */

import type { ChatOffer, Order, Product } from '../types';
import { colors } from '../theme/colors.ts';

const ACTIVE_ORDER_STATUSES = new Set([
  'PENDING_PAYMENT',
  'AWAITING_PAYMENT',
  'PAID_ESCROW_LOCKED',
  'SHIPPED',
  'DELIVERED',
  'DISPUTED',
]);

/**
 * Extrait le message d'erreur le plus pertinent depuis une erreur Axios.
 *
 * Priorités :
 * 1. Champs de validation (response.data.data) → joints par « \n »
 * 2. Message API (response.data.message)
 * 3. err.message
 * 4. fallback fourni
 */
export function extractApiError(err: unknown, fallback = "Une erreur est survenue."): string {
  if (!err || typeof err !== 'object') return fallback;
  const e = err as Record<string, any>;
  const responseData = e?.response?.data;
  if (responseData?.data && typeof responseData.data === 'object') {
    const fieldMessages = Object.values(responseData.data).filter(
      (v): v is string => typeof v === 'string'
    );
    if (fieldMessages.length) return fieldMessages.join('\n');
  }
  if (typeof responseData?.message === 'string' && responseData.message.trim()) {
    return responseData.message.trim();
  }
  if (typeof e?.message === 'string' && e.message.trim()) return e.message.trim();
  return fallback;
}

export function hasActiveOrderForProduct(
  productId: number,
  orders: Array<{ status?: string; product?: { id?: number } | null }>
): boolean {
  return orders.some(
    (order) =>
      order.product?.id === productId &&
      typeof order.status === 'string' &&
      ACTIVE_ORDER_STATUSES.has(order.status)
  );
}

export type SellerListingFilter = 'ALL' | 'ACTIVE' | 'INACTIVE' | 'DRAFT' | 'SOLD';

export const SELLER_LISTING_FILTERS: { id: SellerListingFilter; label: string }[] = [
  { id: 'ALL', label: 'Toutes' },
  { id: 'ACTIVE', label: 'En vente' },
  { id: 'INACTIVE', label: 'Masquées' },
  { id: 'DRAFT', label: 'Brouillons' },
  { id: 'SOLD', label: 'Vendues' },
];

export function filterSellerProducts(
  products: Product[],
  statusFilter: SellerListingFilter,
  searchQuery = ''
): Product[] {
  const q = searchQuery.trim().toLowerCase();
  return products.filter((p) => {
    if (statusFilter !== 'ALL' && p.status !== statusFilter) {
      return false;
    }
    if (q) {
      return (
        p.title.toLowerCase().includes(q) ||
        Boolean(p.brand && p.brand.toLowerCase().includes(q))
      );
    }
    return true;
  });
}

export function canToggleProductStatus(product: Pick<Product, 'status'>): boolean {
  return product.status !== 'SOLD' && product.status !== 'RESERVED';
}

export function getNextProductToggleStatus(
  currentStatus: Product['status']
): 'ACTIVE' | 'INACTIVE' {
  return currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
}

export function getProductStatusLabel(status: Product['status']): string {
  switch (status) {
    case 'ACTIVE':
      return 'En vente';
    case 'INACTIVE':
      return 'Masquée';
    case 'SOLD':
      return 'Vendu';
    case 'RESERVED':
      return 'Réservé';
    case 'DRAFT':
      return 'Brouillon';
    case 'PENDING_APPROVAL':
      return 'En validation';
    default:
      return 'Indisponible';
  }
}

export interface StatusBadgeStyle {
  label: string;
  backgroundColor: string;
  textColor: string;
  borderColor: string;
}

const OFFER_STATUS_MAP: Record<string, StatusBadgeStyle> = {
  OFFER_SENT: {
    label: 'En attente',
    backgroundColor: '#FFFBEB',
    textColor: '#B45309',
    borderColor: '#FDE68A',
  },
  PENDING: {
    label: 'En attente',
    backgroundColor: '#FFFBEB',
    textColor: '#B45309',
    borderColor: '#FDE68A',
  },
  OFFER_ACCEPTED: {
    label: 'Acceptée',
    backgroundColor: '#ECFDF5',
    textColor: '#047857',
    borderColor: '#A7F3D0',
  },
  ACCEPTED: {
    label: 'Acceptée',
    backgroundColor: '#ECFDF5',
    textColor: '#047857',
    borderColor: '#A7F3D0',
  },
  OFFER_DECLINED: {
    label: 'Refusée',
    backgroundColor: '#FFF1F2',
    textColor: '#BE123C',
    borderColor: '#FECDD3',
  },
  DECLINED: {
    label: 'Refusée',
    backgroundColor: '#FFF1F2',
    textColor: '#BE123C',
    borderColor: '#FECDD3',
  },
  REJECTED: {
    label: 'Refusée',
    backgroundColor: '#FFF1F2',
    textColor: '#BE123C',
    borderColor: '#FECDD3',
  },
  OFFER_CANCELLED: {
    label: 'Annulée',
    backgroundColor: '#F1F5F9',
    textColor: '#475569',
    borderColor: '#CBD5E1',
  },
  CANCELLED: {
    label: 'Annulée',
    backgroundColor: '#F1F5F9',
    textColor: '#475569',
    borderColor: '#CBD5E1',
  },
  OFFER_EXPIRED: {
    label: 'Expirée',
    backgroundColor: '#F1F5F9',
    textColor: '#64748B',
    borderColor: '#E2E8F0',
  },
  EXPIRED: {
    label: 'Expirée',
    backgroundColor: '#F1F5F9',
    textColor: '#64748B',
    borderColor: '#E2E8F0',
  },
  PAID_ESCROW: {
    label: 'Payée (Séquestre)',
    backgroundColor: colors.primaryLight,
    textColor: colors.primary,
    borderColor: colors.primaryBorder,
  },
  PAID: {
    label: 'Payée (Séquestre)',
    backgroundColor: colors.primaryLight,
    textColor: colors.primary,
    borderColor: colors.primaryBorder,
  },
};

export function getOfferStatusMeta(offer: Pick<ChatOffer, 'status' | 'isExpired'>): StatusBadgeStyle {
  if (offer.isExpired && (offer.status === 'OFFER_SENT' || offer.status === 'PENDING')) {
    return OFFER_STATUS_MAP.OFFER_EXPIRED;
  }
  return (
    OFFER_STATUS_MAP[offer.status] || {
      label: offer.status,
      backgroundColor: '#F1F5F9',
      textColor: '#475569',
      borderColor: '#CBD5E1',
    }
  );
}

export function isOfferPending(offer: Pick<ChatOffer, 'status' | 'isExpired'>): boolean {
  return (offer.status === 'OFFER_SENT' || offer.status === 'PENDING') && !offer.isExpired;
}

export function getOfferRemainingHours(offer: Pick<ChatOffer, 'secondsRemaining'>): number {
  return Math.max(0, Math.floor((offer.secondsRemaining || 0) / 3600));
}

export function getOfferDisplayAmount(offer: Pick<ChatOffer, 'agreedPrice' | 'offeredPrice'>): number {
  return offer.agreedPrice ?? offer.offeredPrice ?? 0;
}

export function buildChatParamsFromOffer(
  offer: Pick<ChatOffer, 'conversationId' | 'productId' | 'sellerId'>,
  currentUserId?: number
): { conversationId: number; productId?: number; sellerId?: number } {
  return {
    conversationId: offer.conversationId,
    productId: offer.productId,
    sellerId: offer.sellerId ?? currentUserId,
  };
}

const ORDER_STATUS_MAP: Record<string, StatusBadgeStyle> = {
  PAID_ESCROW_LOCKED: {
    label: 'PAYÉ SOUS SÉQUESTRE',
    backgroundColor: colors.primaryLight,
    textColor: colors.primary,
    borderColor: colors.primaryBorder,
  },
  COMPLETED: {
    label: 'TERMINÉE',
    backgroundColor: '#ECFDF5',
    textColor: '#047857',
    borderColor: '#A7F3D0',
  },
  IN_TRANSIT: {
    label: 'EN LIVRAISON',
    backgroundColor: '#EFF6FF',
    textColor: '#1D4ED8',
    borderColor: '#BFDBFE',
  },
  DELIVERED: {
    label: 'LIVRÉE',
    backgroundColor: '#ECFDF5',
    textColor: '#047857',
    borderColor: '#A7F3D0',
  },
  CANCELLED: {
    label: 'ANNULÉE',
    backgroundColor: '#FFF1F2',
    textColor: '#BE123C',
    borderColor: '#FECDD3',
  },
  REFUNDED: {
    label: 'REMBOURSÉE',
    backgroundColor: '#FFF1F2',
    textColor: '#BE123C',
    borderColor: '#FECDD3',
  },
  DISPUTED: {
    label: 'LITIGE',
    backgroundColor: '#FFFBEB',
    textColor: '#B45309',
    borderColor: '#FDE68A',
  },
};

export function getSellerOrderStatusMeta(status?: string): StatusBadgeStyle {
  if (!status) {
    return {
      label: 'EN COURS',
      backgroundColor: '#F1F5F9',
      textColor: '#475569',
      borderColor: '#CBD5E1',
    };
  }
  return (
    ORDER_STATUS_MAP[status] || {
      label: status,
      backgroundColor: '#F1F5F9',
      textColor: '#475569',
      borderColor: '#CBD5E1',
    }
  );
}

export function canMarkOrderReadyForPickup(
  order: Pick<Order, 'status' | 'deliveryStatus'>
): boolean {
  return (
    order.status === 'PAID_ESCROW_LOCKED' &&
    (!order.deliveryStatus || order.deliveryStatus === 'PENDING')
  );
}

export function computeSellerSalesSummary(orders: Pick<Order, 'status' | 'sellerPayout'>[]): {
  totalOrders: number;
  activeEscrowCount: number;
  completedCount: number;
  totalNetPayout: number;
} {
  let activeEscrowCount = 0;
  let completedCount = 0;
  let totalNetPayout = 0;

  for (const ord of orders) {
    if (ord.status === 'PAID_ESCROW_LOCKED' || ord.status === 'IN_TRANSIT' || ord.status === 'DELIVERED') {
      activeEscrowCount += 1;
      totalNetPayout += Number(ord.sellerPayout || 0);
    } else if (ord.status === 'COMPLETED') {
      completedCount += 1;
      totalNetPayout += Number(ord.sellerPayout || 0);
    }
  }

  return {
    totalOrders: orders.length,
    activeEscrowCount,
    completedCount,
    totalNetPayout,
  };
}
