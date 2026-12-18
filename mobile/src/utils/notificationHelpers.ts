/**
 * Utilitaires purs pour le Centre de Notifications Mobile (US-26)
 *
 * Résout la destination de navigation mobile (OrderDetailScreen, ChatScreen, ProductDetail, MainTabs)
 * à partir du lien et du type d'une alerte, formate la date relative et fusionne les notifications temps réel.
 */

import type { AppNotification } from '../types';

export type NotificationNavigationTarget =
  | { screen: 'OrderDetail'; params: { orderId: number } }
  | { screen: 'Chat'; params: { conversationId: number } }
  | { screen: 'ProductDetail'; params: { id: number } }
  | { screen: 'MainTabs'; params: { screen: 'Messages' | 'Profil' | 'Catalogue' } };

export function resolveNotificationTarget(
  notif: Pick<AppNotification, 'link' | 'type'>
): NotificationNavigationTarget {
  const link = notif.link?.trim() || '';

  // 1. Lien direct vers une commande (/orders/123 ou /seller/orders/123)
  const orderMatch = link.match(/\/(?:seller\/)?orders\/(\d+)/);
  if (orderMatch) {
    const orderId = parseInt(orderMatch[1], 10);
    if (!Number.isNaN(orderId)) {
      return { screen: 'OrderDetail', params: { orderId } };
    }
  }

  // 2. Lien direct vers une conversation (/messages/45, /messages?id=45, /messages?conversation=45)
  const msgPathMatch = link.match(/\/messages\/(\d+)/);
  if (msgPathMatch) {
    const conversationId = parseInt(msgPathMatch[1], 10);
    if (!Number.isNaN(conversationId)) {
      return { screen: 'Chat', params: { conversationId } };
    }
  }
  const msgQueryMatch = link.match(/\/messages\?(?:.*&)?(?:id|conversation)=(\d+)/);
  if (msgQueryMatch) {
    const conversationId = parseInt(msgQueryMatch[1], 10);
    if (!Number.isNaN(conversationId)) {
      return { screen: 'Chat', params: { conversationId } };
    }
  }

  // 3. Lien direct vers un produit (/product/12 ou /products/12)
  const productMatch = link.match(/\/products?\/(\d+)/);
  if (productMatch) {
    const id = parseInt(productMatch[1], 10);
    if (!Number.isNaN(id)) {
      return { screen: 'ProductDetail', params: { id } };
    }
  }

  // 4. Fallbacks alignés sur le Web (Navbar.tsx)
  const type = (notif.type || '').toUpperCase();
  if (link.startsWith('/messages') || type === 'NEW_MESSAGE' || type.includes('OFFER')) {
    return { screen: 'MainTabs', params: { screen: 'Messages' } };
  }
  if (
    link.startsWith('/profile') ||
    link.startsWith('/users/') ||
    type.includes('ORDER') ||
    type.includes('PAYMENT') ||
    type.includes('DELIVERY') ||
    type === 'NEW_REVIEW'
  ) {
    return { screen: 'MainTabs', params: { screen: 'Profil' } };
  }

  return { screen: 'MainTabs', params: { screen: 'Catalogue' } };
}

export type NotificationCategory = 'orders' | 'messages' | 'system';
export type NotificationFilter = 'all' | 'unread' | 'orders' | 'messages';

interface NotificationLike {
  type: string;
  link?: string | null;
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
    type.includes('ORDER') ||
    type.includes('PAYMENT') ||
    type.includes('DELIVERY') ||
    type.includes('ESCROW') ||
    type.includes('REVIEW') ||
    type.includes('DISPUTE') ||
    type.includes('REFUND') ||
    type.includes('PAYOUT') ||
    type.includes('RECONCILIATION') ||
    link.startsWith('/orders')
  ) {
    return 'orders';
  }

  return 'system';
}

/**
 * Filtre les notifications selon l'onglet actif du panneau.
 */
export function filterNotifications<T extends NotificationLike & { isRead: boolean }>(
  notifications: T[],
  filter: NotificationFilter
): T[] {
  if (filter === 'all') return notifications;
  if (filter === 'unread') return notifications.filter((n) => !n.isRead);
  return notifications.filter((n) => classifyNotification(n) === filter);
}

/**
 * Regroupe les notifications entre "Aujourd'hui" et "Plus anciennes".
 */
export function groupNotificationsByRecency<T extends { createdAt: string }>(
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

export function formatNotificationRelativeTime(
  dateStr?: string | null,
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

export function mergeIncomingNotification(
  existing: AppNotification[],
  incoming: AppNotification,
  maxItems = 30
): AppNotification[] {
  const withoutDuplicate = existing.filter((item) => item.id !== incoming.id);
  return [incoming, ...withoutDuplicate].slice(0, maxItems);
}
