export type PaymentErrorDestination = 'order' | 'product' | 'catalog' | 'support';

export interface PaymentErrorInput {
  status?: number;
  message?: string | null;
  network?: boolean;
  retryAfterSeconds?: number | null;
}

export interface PaymentErrorDescription {
  title: string;
  action: string;
  canRetry: boolean;
  goTo?: PaymentErrorDestination;
}

function normalizeMessage(message: string | null | undefined): string {
  return (message || '').trim().toLowerCase();
}

function clampRetryAfter(seconds: number | null | undefined): number {
  const num = Number(seconds);
  if (!Number.isFinite(num)) return 30;
  return Math.min(600, Math.max(1, Math.round(num)));
}

/**
 * Extrait les métadonnées utiles d'une erreur HTTP sans jamais les exposer directement à l'utilisateur.
 */
export function extractPaymentErrorInput(err: any): PaymentErrorInput {
  const status = err?.response?.status;
  const message = typeof err?.response?.data?.message === 'string' ? err.response.data.message : '';
  const network =
    !err?.response ||
    err?.code === 'ERR_NETWORK' ||
    err?.code === 'ECONNABORTED';
  const rawRetry =
    err?.response?.data?.data?.retryAfterSeconds ??
    err?.response?.headers?.['retry-after'];
  const parsedRetry = rawRetry !== undefined && rawRetry !== null ? Number(rawRetry) : undefined;
  return {
    status,
    message,
    network,
    retryAfterSeconds: Number.isFinite(parsedRetry) ? parsedRetry : undefined,
  };
}

/**
 * Traduit une erreur de paiement en message français actionnable, sans jamais afficher le texte brut
 * du serveur ni de PayTech.
 *
 * Point d'intégration : code d'erreur stable renvoyé par le backend (remplacera la correspondance sur le texte).
 */
export function describePaymentError(input: PaymentErrorInput): PaymentErrorDescription {
  const msg = normalizeMessage(input.message);
  const status = input.status;

  if (msg.includes('suspendu')) {
    return {
      title: 'Compte temporairement suspendu',
      action: "Votre compte ne permet pas d'effectuer de paiement actuellement. Contactez le support ReVibe FliP.",
      canRetry: false,
      goTo: 'support',
    };
  }

  if (msg.includes('commande non trouvée') || msg.includes('commande introuvable')) {
    return {
      title: 'Commande introuvable',
      action: "Cette commande n'existe plus ou n'est pas accessible. Retournez au catalogue pour vérifier.",
      canRetry: false,
      goTo: 'catalog',
    };
  }

  if (
    status === 403 ||
    msg.includes('propres commandes') ||
    msg.includes('accès refusé')
  ) {
    return {
      title: 'Accès non autorisé',
      action: "Vous ne pouvez régler que vos propres commandes. Vérifiez le compte connecté.",
      canRetry: false,
      goTo: 'catalog',
    };
  }

  if (msg.includes('déjà été payée') || msg.includes('déjà payée')) {
    return {
      title: 'Commande déjà payée',
      action: 'Cette commande est déjà réglée et protégée sous séquestre. Consultez son suivi.',
      canRetry: false,
      goTo: 'order',
    };
  }

  if (
    msg.includes('délai de réservation') ||
    msg.includes('expirée') ||
    msg.includes('annulée')
  ) {
    return {
      title: 'Réservation expirée ou commande annulée',
      action: "Le délai de paiement est dépassé et l'article a été remis en vente. Revenez sur l'annonce pour commander à nouveau.",
      canRetry: false,
      goTo: 'product',
    };
  }

  if (msg.includes("offre n'a pas été acceptée") || msg.includes('offre liée introuvable')) {
    return {
      title: 'Offre non disponible pour paiement',
      action: "Cette offre n'est plus valide ou n'a pas été acceptée par le vendeur.",
      canRetry: false,
      goTo: 'catalog',
    };
  }

  if (
    msg.includes('déjà été vendu') ||
    msg.includes('déjà vendu') ||
    msg.includes("n'est plus disponible")
  ) {
    return {
      title: 'Article déjà vendu',
      action: "Cet article n'est plus disponible à l'achat. Découvrez des articles similaires dans le catalogue.",
      canRetry: false,
      goTo: 'catalog',
    };
  }

  if (
    msg.startsWith('paytech a refusé') ||
    msg.includes('passerelle de paiement') ||
    msg.includes("paytech n'a pas retourné") ||
    msg.includes('réponse paytech invalide')
  ) {
    return {
      title: 'Service de paiement momentanément indisponible',
      action: 'Le prestataire de paiement ne répond pas comme prévu. Vous pouvez réessayer ou choisir un autre moyen.',
      canRetry: true,
    };
  }

  if (status === 429) {
    const waitSeconds = clampRetryAfter(input.retryAfterSeconds);
    return {
      title: 'Trop de tentatives',
      action: `Veuillez patienter ${waitSeconds} s avant de relancer le paiement.`,
      canRetry: true,
    };
  }

  if (status === 400 || msg.includes('validation')) {
    return {
      title: 'Informations à vérifier',
      action: 'Vérifiez les informations saisies (numéro Mobile Money et coordonnées de livraison) puis réessayez.',
      canRetry: true,
    };
  }

  if (input.network || (status !== undefined && status >= 500)) {
    return {
      title: 'Connexion interrompue',
      action: 'Le serveur est momentanément inaccessible. Vérifiez votre connexion et réessayez dans quelques instants.',
      canRetry: true,
    };
  }

  return {
    title: 'Paiement non lancé',
    action: "Le paiement n'a pas pu être lancé. Vous pouvez réessayer ou choisir un autre moyen.",
    canRetry: true,
  };
}
