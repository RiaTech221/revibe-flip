export type NotificationCategory = 'orders' | 'messages' | 'system';
export type NotificationFilter = 'all' | 'unread' | 'orders' | 'messages';

export interface NotificationLike {
  id: number;
  title: string;
  message: string;
  type: string;
  link?: string;
  isRead: boolean;
  createdAt: string;
}

/**
 * Classe une notification dans une catégorie métier claire pour le panneau de notifications.
 */
export function classifyNotification(
  notif: Pick<NotificationLike, 'type' | 'link'>
): NotificationCategory {
  const type = (notif.type || '').toUpperCase();
  const link = (notif.link || '').trim();

  if (
    type === 'NEW_MESSAGE' ||
    type.includes('MESSAGE') ||
    type.includes('OFFER') ||
    link.startsWith('/messages')
  ) {
    return 'messages';
  }

  if (
    type.includes('DISPUTE') ||
    type.includes('REFUND') ||
    type.includes('PAYOUT') ||
    type.includes('RECONCILIATION') ||
    link.startsWith('/finance')
  ) {
    return 'orders';
  }

  if (
    type.includes('ORDER') ||
    type.includes('PAYMENT') ||
    type.includes('DELIVERY') ||
    type.includes('ESCROW') ||
    type.includes('REVIEW') ||
    link.startsWith('/orders')
  ) {
    return 'orders';
  }

  return 'system';
}

/**
 * Résout le lien direct vers la commande ou la conversation correspondante.
 */
export function resolveNotificationLink(
  notif: Pick<NotificationLike, 'type' | 'link'>
): string {
  const rawLink = (notif.link || '').trim();

  if (rawLink && rawLink.startsWith('/')) {
    if (rawLink.startsWith('/messages/')) {
      const convId = rawLink.replace('/messages/', '').split('?')[0];
      return convId ? `/messages?id=${convId}` : '/messages';
    }
    if (rawLink.startsWith('/messages?conversation=')) {
      return rawLink.replace('/messages?conversation=', '/messages?id=');
    }
    if (rawLink.startsWith('/users/')) {
      return '/profile';
    }
    return rawLink;
  }

  const category = classifyNotification(notif);
  if (category === 'messages') {
    return '/messages';
  }
  if (category === 'orders') {
    return '/profile?tab=orders';
  }
  return '/catalog';
}

/**
 * Filtre les notifications selon l'onglet actif du panneau.
 */
export function filterNotifications<T extends NotificationLike>(
  notifications: T[],
  filter: NotificationFilter
): T[] {
  if (filter === 'all') return notifications;
  if (filter === 'unread') return notifications.filter((n) => !n.isRead);
  return notifications.filter((n) => classifyNotification(n) === filter);
}

/**
 * Regroupe les notifications entre "Aujourd'hui" (< 24h ou même jour civil) et "Plus anciennes".
 */
export function groupNotificationsByRecency<T extends Pick<NotificationLike, 'createdAt'>>(
  notifications: T[],
  now: Date = new Date()
): { today: T[]; earlier: T[] } {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const today: T[] = [];
  const earlier: T[] = [];

  for (const notif of notifications) {
    const ts = notif.createdAt ? new Date(notif.createdAt).getTime() : NaN;
    if (!Number.isNaN(ts) && ts >= startOfToday) {
      today.push(notif);
    } else {
      earlier.push(notif);
    }
  }

  return { today, earlier };
}

/**
 * Formate l'ancienneté relative d'une notification en français concis.
 */
export function formatNotificationRelativeTime(
  dateStr?: string,
  nowMs: number = Date.now()
): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Math.max(0, nowMs - date.getTime());
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "À l'instant";
  if (diffMin < 60) return `Il y a ${diffMin} min`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;

  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}
