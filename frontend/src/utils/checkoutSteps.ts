export type CheckoutStepId = 'DELIVERY' | 'PAYMENT' | 'CONFIRMATION';

export interface CheckoutStepMeta {
  id: CheckoutStepId;
  label: string;
}

export interface WebCheckoutFormData {
  deliveryMode: 'HOME_DELIVERY' | 'DIRECT_HANDOVER';
  clientName: string;
  deliveryPhone: string;
  deliveryCity: string;
  deliveryAddress: string;
  paymentPhone: string;
}

export const CHECKOUT_STEPS: readonly CheckoutStepMeta[] = [
  { id: 'DELIVERY', label: 'Livraison' },
  { id: 'PAYMENT', label: 'Paiement' },
  { id: 'CONFIRMATION', label: 'Confirmation' },
];

export function getCheckoutStepIndex(step: CheckoutStepId): number {
  return CHECKOUT_STEPS.findIndex((s) => s.id === step);
}

/**
 * Avance d'une étape dans le tunnel de commande sans dépasser la dernière étape.
 */
export function nextCheckoutStep(step: CheckoutStepId): CheckoutStepId {
  const idx = getCheckoutStepIndex(step);
  if (idx < 0 || idx >= CHECKOUT_STEPS.length - 1) return 'CONFIRMATION';
  return CHECKOUT_STEPS[idx + 1].id;
}

/**
 * Recule d'une étape dans le tunnel de commande sans perdre les champs saisis.
 */
export function prevCheckoutStep(step: CheckoutStepId): CheckoutStepId {
  const idx = getCheckoutStepIndex(step);
  if (idx <= 0) return 'DELIVERY';
  return CHECKOUT_STEPS[idx - 1].id;
}

/**
 * Valide une étape du tunnel web avec exactement les règles de validation d'origine de CheckoutPage.
 */
export function validateCheckoutStep(
  step: CheckoutStepId,
  data: WebCheckoutFormData
): string | null {
  if (step === 'DELIVERY' || step === 'CONFIRMATION') {
    if (!data.clientName.trim()) {
      return 'Veuillez saisir le nom complet du destinataire.';
    }
    if (!data.deliveryPhone.trim()) {
      return 'Veuillez saisir le numéro de téléphone pour le livreur.';
    }
    if (
      data.deliveryMode === 'HOME_DELIVERY' &&
      (!data.deliveryCity.trim() || !data.deliveryAddress.trim())
    ) {
      return 'Veuillez renseigner la ville et l’adresse complète de livraison.';
    }
  }

  if (step === 'PAYMENT' || step === 'CONFIRMATION') {
    if (!data.paymentPhone.trim() && !data.deliveryPhone.trim()) {
      return 'Veuillez saisir votre numéro Mobile Money pour le paiement.';
    }
  }

  return null;
}
