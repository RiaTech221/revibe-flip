export type OrderDeliveryMode = 'HOME_DELIVERY' | 'DIRECT_HANDOVER';

export interface OrderAmounts {
  itemPrice: number;
  validationFee: number;
  deliveryFee: number;
  totalAmount: number;
}

export interface OrderAmountSource {
  itemPrice?: number | null;
  agreedPrice?: number | null;
  validationFee?: number | null;
  deliveryFee?: number | null;
  totalAmount?: number | null;
}

const HOME_DELIVERY_FEE_FCFA = 2000;
const VALIDATION_FEE_RATE = 0.01;

/**
 * Estime localement les montants avant création de la commande.
 * Règle : frais de validation 1 % arrondis à l'entier, livraison 2 000 FCFA à domicile ou 0 en main propre.
 * Pourquoi : l'affichage avant soumission reste une estimation ; le serveur recalcule toujours les montants réels.
 *
 * Point d'intégration : devis de montants fourni par le serveur avant création de commande.
 */
export function estimateOrderAmounts(
  itemPrice: number,
  deliveryMode: OrderDeliveryMode
): OrderAmounts {
  const safePrice = Number.isFinite(itemPrice) && itemPrice > 0 ? itemPrice : 0;
  const validationFee = Math.round(safePrice * VALIDATION_FEE_RATE);
  const deliveryFee = deliveryMode === 'HOME_DELIVERY' ? HOME_DELIVERY_FEE_FCFA : 0;
  return {
    itemPrice: safePrice,
    validationFee,
    deliveryFee,
    totalAmount: safePrice + validationFee + deliveryFee,
  };
}

/**
 * Lit les montants autoritaires renvoyés par le serveur (OrderDto) sans recalcul client.
 */
export function amountsFromOrder(order: OrderAmountSource): OrderAmounts {
  const itemPrice = Number(order.itemPrice ?? order.agreedPrice ?? 0) || 0;
  const validationFee = Number(order.validationFee ?? 0) || 0;
  const deliveryFee = Number(order.deliveryFee ?? 0) || 0;
  const totalAmount = Number(order.totalAmount ?? 0) || 0;
  return {
    itemPrice,
    validationFee,
    deliveryFee,
    totalAmount,
  };
}

/**
 * Indique si la décomposition vendeur (commission 20 % et net vendeur) doit être affichée.
 * Règle : visible uniquement pour le vendeur de la commande, jamais pour l'acheteur.
 */
export function shouldShowSellerBreakdown(
  order: { seller?: { id?: number | null } | null } | null | undefined,
  currentUserId: number | null | undefined
): boolean {
  if (currentUserId === null || currentUserId === undefined) return false;
  const sellerId = order?.seller?.id;
  if (sellerId === null || sellerId === undefined) return false;
  return Number(sellerId) === Number(currentUserId);
}
