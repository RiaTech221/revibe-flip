/**
 * Fonctions pures de gestion du mode maintenance et des interrupteurs de fonctionnalités (US-46).
 */

export type PlatformFeatureKey =
  | 'REGISTRATION'
  | 'PAYMENT'
  | 'LISTING_PUBLICATION'
  | 'MESSAGING';

export interface PlatformStatus {
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
  registrationEnabled: boolean;
  registrationOtpEnabled: boolean;
  paymentEnabled: boolean;
  listingPublicationEnabled: boolean;
  messagingEnabled: boolean;
  messageRetentionEnabled: boolean;
  messageRetentionDays: number;
  contactMaskingBotEnabled: boolean;
  sellerPhoneUnlockFee: number;
}

export const DEFAULT_PLATFORM_STATUS: PlatformStatus = {
  maintenanceMode: false,
  maintenanceMessage: null,
  registrationEnabled: true,
  registrationOtpEnabled: true,
  paymentEnabled: true,
  listingPublicationEnabled: true,
  messagingEnabled: true,
  messageRetentionEnabled: false,
  messageRetentionDays: 90,
  contactMaskingBotEnabled: true,
  sellerPhoneUnlockFee: 500,
};

export const DEFAULT_MAINTENANCE_MESSAGE =
  'La plateforme est temporairement en maintenance. Veuillez réessayer dans quelques instants.';

export function parsePlatformStatus(raw: unknown): PlatformStatus {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PLATFORM_STATUS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    maintenanceMode: obj.maintenanceMode === true,
    maintenanceMessage:
      typeof obj.maintenanceMessage === 'string' && obj.maintenanceMessage.trim().length > 0
        ? obj.maintenanceMessage.trim()
        : null,
    registrationEnabled: obj.registrationEnabled !== false,
    registrationOtpEnabled: obj.registrationOtpEnabled !== false,
    paymentEnabled: obj.paymentEnabled !== false,
    listingPublicationEnabled: obj.listingPublicationEnabled !== false,
    messagingEnabled: obj.messagingEnabled !== false,
    messageRetentionEnabled: obj.messageRetentionEnabled === true,
    messageRetentionDays:
      typeof obj.messageRetentionDays === 'number' &&
      Number.isFinite(obj.messageRetentionDays) &&
      obj.messageRetentionDays >= 7
        ? Math.floor(obj.messageRetentionDays)
        : 90,
    contactMaskingBotEnabled: obj.contactMaskingBotEnabled !== false,
    sellerPhoneUnlockFee:
      typeof obj.sellerPhoneUnlockFee === 'number' &&
      Number.isFinite(obj.sellerPhoneUnlockFee) &&
      obj.sellerPhoneUnlockFee > 0
        ? obj.sellerPhoneUnlockFee
        : 500,
  };
}

/**
 * Retourne vrai lorsqu'une confirmation de suppression définitive est requise :
 * activation de la suppression automatique ou réduction de la durée active.
 */
export function needsRetentionConfirmation(
  prevEnabled: boolean,
  prevDays: number,
  nextEnabled: boolean,
  nextDays: number
): boolean {
  if (!nextEnabled) {
    return false;
  }
  if (!prevEnabled) {
    return true;
  }
  return nextDays < prevDays;
}

export function shouldShowMaintenance(
  status: PlatformStatus,
  user: { role?: string } | null | undefined,
  pathname: string
): boolean {
  if (!status.maintenanceMode) {
    return false;
  }
  if (user?.role === 'ROLE_ADMIN') {
    return false;
  }
  const cleanPath = (pathname || '/').trim().toLowerCase().replace(/\/+$/, '') || '/';
  if (cleanPath === '/login' || cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
    return false;
  }
  return true;
}

export function featureBlocked(status: PlatformStatus, feature: PlatformFeatureKey): boolean {
  switch (feature) {
    case 'REGISTRATION':
      return !status.registrationEnabled;
    case 'PAYMENT':
      return !status.paymentEnabled;
    case 'LISTING_PUBLICATION':
      return !status.listingPublicationEnabled;
    case 'MESSAGING':
      return !status.messagingEnabled;
    default:
      return false;
  }
}

/**
 * Extrait le message renvoyé par le serveur UNIQUEMENT pour les codes prévus
 * (FEATURE_DISABLED et MAINTENANCE_MODE). Ne renvoie jamais un message brut pour d'autres erreurs.
 */
export function extractPlatformErrorMessage(error: unknown): string | null {
  const err = error as {
    response?: { data?: { message?: unknown; data?: { code?: unknown } } };
  };
  const code = err?.response?.data?.data?.code;
  if (code !== 'FEATURE_DISABLED' && code !== 'MAINTENANCE_MODE') {
    return null;
  }
  const message = err?.response?.data?.message;
  return typeof message === 'string' && message.trim().length > 0 ? message.trim() : null;
}
