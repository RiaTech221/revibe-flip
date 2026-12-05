export interface DeliveryStepItem {
  key: string;
  label: string;
}

export interface DeliveryStepsResult {
  steps: DeliveryStepItem[];
  currentIndex: number;
  isCancelled: boolean;
}

const HOME_DELIVERY_STEPS: DeliveryStepItem[] = [
  { key: 'PENDING', label: 'En attente de prise en charge' },
  { key: 'PICKED_UP', label: 'Pris en charge' },
  { key: 'IN_TRANSIT', label: 'En acheminement' },
  { key: 'OUT_FOR_DELIVERY', label: 'En cours de livraison' },
  { key: 'DELIVERED', label: 'Livré' },
];

const DIRECT_HANDOVER_STEPS: DeliveryStepItem[] = [
  { key: 'PAYMENT_SECURED', label: 'Paiement sécurisé' },
  { key: 'HANDOVER_AGREED', label: 'Remise convenue avec le vendeur' },
  { key: 'RECEIPT_CONFIRMED', label: 'Réception confirmée' },
];

/**
 * Calcule la liste des étapes de suivi et l'index courant selon le mode de livraison.
 * Règle : 5 statuts logistiques pour HOME_DELIVERY (DISPATCHED assimilé à PICKED_UP),
 * 3 étapes déduites du statut commande pour DIRECT_HANDOVER.
 */
export function deliverySteps(
  deliveryStatus: string | null | undefined,
  deliveryMode: string | null | undefined,
  orderStatus: string | null | undefined
): DeliveryStepsResult {
  const normalizedDelivery = (deliveryStatus || '').toUpperCase();
  const normalizedOrder = (orderStatus || '').toUpperCase();
  const isCancelled =
    normalizedDelivery === 'CANCELLED' ||
    normalizedOrder === 'CANCELLED' ||
    normalizedOrder === 'EXPIRED';

  if (deliveryMode === 'DIRECT_HANDOVER') {
    if (isCancelled) {
      return { steps: DIRECT_HANDOVER_STEPS, currentIndex: 0, isCancelled: true };
    }
    let currentIndex = 0;
    if (normalizedOrder === 'COMPLETED') {
      currentIndex = 2;
    } else if (
      normalizedOrder === 'PAID_ESCROW_LOCKED' ||
      normalizedOrder === 'SHIPPED' ||
      normalizedOrder === 'DELIVERED' ||
      normalizedOrder === 'DISPUTED'
    ) {
      currentIndex = 1;
    }
    return { steps: DIRECT_HANDOVER_STEPS, currentIndex, isCancelled: false };
  }

  if (isCancelled) {
    return { steps: HOME_DELIVERY_STEPS, currentIndex: 0, isCancelled: true };
  }

  let currentIndex = 0;
  switch (normalizedDelivery) {
    case 'PICKED_UP':
    case 'DISPATCHED':
      currentIndex = 1;
      break;
    case 'IN_TRANSIT':
      currentIndex = 2;
      break;
    case 'OUT_FOR_DELIVERY':
      currentIndex = 3;
      break;
    case 'DELIVERED':
      currentIndex = 4;
      break;
    case 'PENDING':
    default:
      currentIndex = 0;
      break;
  }

  return { steps: HOME_DELIVERY_STEPS, currentIndex, isCancelled: false };
}
