export type PublishStepId = 'PHOTOS' | 'INFO' | 'PRICE' | 'PREVIEW';

export interface PublishStepMeta {
  id: PublishStepId;
  label: string;
}

export type ListingFieldKey =
  | 'images'
  | 'title'
  | 'categoryId'
  | 'condition'
  | 'price'
  | 'originalPrice'
  | 'locationCity';

export type ListingFieldErrors = Partial<Record<ListingFieldKey, string>>;

export interface ListingFormValidationInput {
  images: string[];
  title: string;
  categoryId: number | '' | null;
  condition: string;
  price: number | string;
  originalPrice?: number | string | null;
  locationCity?: string;
}

export const PUBLISH_STEPS: readonly PublishStepMeta[] = [
  { id: 'PHOTOS', label: 'Photos' },
  { id: 'INFO', label: 'Informations' },
  { id: 'PRICE', label: 'Prix' },
  { id: 'PREVIEW', label: 'Aperçu' },
];

export const MAX_LISTING_PHOTOS = 5;
export const MIN_LISTING_PRICE_FCFA = 100;

export function getPublishStepIndex(step: PublishStepId): number {
  return PUBLISH_STEPS.findIndex((s) => s.id === step);
}

/**
 * Avance d'une étape dans le parcours de publication mobile sans dépasser l'aperçu.
 */
export function nextPublishStep(step: PublishStepId): PublishStepId {
  const idx = getPublishStepIndex(step);
  if (idx < 0 || idx >= PUBLISH_STEPS.length - 1) return 'PREVIEW';
  return PUBLISH_STEPS[idx + 1].id;
}

/**
 * Recule d'une étape dans le parcours de publication mobile sans perdre les champs saisis.
 */
export function prevPublishStep(step: PublishStepId): PublishStepId {
  const idx = getPublishStepIndex(step);
  if (idx <= 0) return 'PHOTOS';
  return PUBLISH_STEPS[idx - 1].id;
}

/**
 * Valide une étape du formulaire de publication mobile et renvoie les erreurs par champ.
 */
export function validateListingStep(
  step: PublishStepId | 'ALL',
  data: ListingFormValidationInput
): ListingFieldErrors {
  const errors: ListingFieldErrors = {};
  const checkAll = step === 'PREVIEW' || step === 'ALL';

  if (step === 'PHOTOS' || checkAll) {
    const validImages = (data.images || []).filter((img) => Boolean(img && img.trim()));
    if (validImages.length === 0) {
      errors.images = 'Ajoutez au moins une photo pour présenter votre article.';
    } else if (validImages.length > MAX_LISTING_PHOTOS) {
      errors.images = `Vous pouvez ajouter au maximum ${MAX_LISTING_PHOTOS} photos par annonce.`;
    }
  }

  if (step === 'INFO' || checkAll) {
    const trimmedTitle = (data.title || '').trim();
    if (!trimmedTitle) {
      errors.title = "Le titre de l'annonce est obligatoire.";
    } else if (trimmedTitle.length < 3) {
      errors.title = 'Le titre doit contenir au moins 3 caractères.';
    } else if (trimmedTitle.length > 150) {
      errors.title = 'Le titre ne doit pas dépasser 150 caractères.';
    }

    const catNum = Number(data.categoryId);
    if (!Number.isFinite(catNum) || catNum <= 0) {
      errors.categoryId = 'Sélectionnez une catégorie.';
    }

    if (!data.condition || !data.condition.trim()) {
      errors.condition = "Choisissez l'état de l'article.";
    }
  }

  if (step === 'PRICE' || checkAll) {
    const priceNum = typeof data.price === 'number' ? data.price : Number(String(data.price || '').replace(/\s+/g, ''));
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      errors.price = 'Indiquez un prix de vente valide en FCFA.';
    } else if (priceNum < MIN_LISTING_PRICE_FCFA) {
      errors.price = `Le prix minimum de vente est de ${MIN_LISTING_PRICE_FCFA} FCFA.`;
    }

    if (data.originalPrice !== undefined && data.originalPrice !== null && String(data.originalPrice).trim() !== '') {
      const origNum = Number(String(data.originalPrice).replace(/\s+/g, ''));
      if (Number.isFinite(origNum) && origNum > 0 && Number.isFinite(priceNum) && origNum < priceNum) {
        errors.originalPrice = "Le prix d'origine doit être supérieur ou égal au prix de vente.";
      }
    }
  }

  return errors;
}

const KNOWN_FIELD_KEYS = new Set<ListingFieldKey>([
  'images',
  'title',
  'categoryId',
  'condition',
  'price',
  'originalPrice',
  'locationCity',
]);

/**
 * Extrait les erreurs de validation serveur (400) champ par champ et fournit un message clair.
 */
export function extractListingServerErrors(
  err: any,
  fallback = "Impossible d'enregistrer l'annonce. Vérifiez les champs et réessayez."
): { fieldErrors: ListingFieldErrors; generalError: string | null } {
  const fieldErrors: ListingFieldErrors = {};
  const response = err?.response;

  if (!response || err?.code === 'ERR_NETWORK' || err?.code === 'ECONNABORTED') {
    return {
      fieldErrors,
      generalError: 'Connexion au serveur impossible. Vérifiez votre réseau et réessayez.',
    };
  }

  const rawFields = response?.data?.data;
  if (rawFields && typeof rawFields === 'object' && !Array.isArray(rawFields)) {
    for (const [key, val] of Object.entries(rawFields)) {
      if (typeof val !== 'string' || !val.trim()) continue;
      const mappedKey = key === 'imageUrls' ? 'images' : key;
      if (KNOWN_FIELD_KEYS.has(mappedKey as ListingFieldKey)) {
        fieldErrors[mappedKey as ListingFieldKey] = val.trim();
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      fieldErrors,
      generalError: 'Veuillez corriger les champs indiqués ci-dessous.',
    };
  }

  if (response.status === 403) {
    return {
      fieldErrors,
      generalError: "Vous n'êtes pas autorisé à effectuer cette action sur cette annonce.",
    };
  }

  if (typeof response?.data?.message === 'string' && response.data.message.trim()) {
    return { fieldErrors, generalError: response.data.message.trim() };
  }

  return { fieldErrors, generalError: fallback };
}

/**
 * Estime la commission plateforme (20 %) et le net vendeur avant publication.
 */
export function estimateSellerPayout(price: number): { commission: number; netPayout: number } {
  const safePrice = Number.isFinite(price) && price > 0 ? price : 0;
  const commission = Math.round(safePrice * 0.2);
  return {
    commission,
    netPayout: Math.max(0, safePrice - commission),
  };
}
