export type CheckoutStepId = 'DELIVERY' | 'PAYMENT' | 'CONFIRMATION';

export interface CheckoutStepMeta {
  id: CheckoutStepId;
  label: string;
}

export interface MobileCheckoutFormData {
  deliveryMode: 'HOME_DELIVERY' | 'DIRECT_HANDOVER';
  deliveryAddress: string;
  phoneNumber: string;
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
 * Avance d'une étape dans le tunnel mobile sans dépasser la confirmation.
 */
export function nextCheckoutStep(step: CheckoutStepId): CheckoutStepId {
  const idx = getCheckoutStepIndex(step);
  if (idx < 0 || idx >= CHECKOUT_STEPS.length - 1) return 'CONFIRMATION';
  return CHECKOUT_STEPS[idx + 1].id;
}

/**
 * Recule d'une étape dans le tunnel mobile sans perdre les champs saisis.
 */
export function prevCheckoutStep(step: CheckoutStepId): CheckoutStepId {
  const idx = getCheckoutStepIndex(step);
  if (idx <= 0) return 'DELIVERY';
  return CHECKOUT_STEPS[idx - 1].id;
}

/**
 * Valide une étape du tunnel mobile (adresse requise uniquement pour HOME_DELIVERY).
 */
export function validateCheckoutStep(
  step: CheckoutStepId,
  data: MobileCheckoutFormData
): string | null {
  if (step === 'DELIVERY' || step === 'CONFIRMATION') {
    if (data.deliveryMode === 'HOME_DELIVERY' && !data.deliveryAddress.trim()) {
      return 'Veuillez préciser votre adresse ou quartier de livraison.';
    }
  }

  if (step === 'PAYMENT' || step === 'CONFIRMATION') {
    if (!data.phoneNumber.trim()) {
      return 'Veuillez renseigner votre numéro Wave, Orange Money ou Free Money.';
    }
  }

  return null;
}
