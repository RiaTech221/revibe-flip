import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyNotification,
  resolveNotificationLink,
  filterNotifications,
  groupNotificationsByRecency,
  type NotificationLike,
} from '../utils/notificationHelpers.ts';

const SAMPLE_NOTIFICATIONS: NotificationLike[] = [
  {
    id: 1,
    title: 'Nouveau message',
    message: 'Awa vous a répondu sur Bazin Riche',
    type: 'NEW_MESSAGE',
    link: '/messages?conversation=14',
    isRead: false,
    createdAt: '2026-12-05T18:30:00Z',
  },
  {
    id: 2,
    title: 'Offre acceptée',
    message: 'Votre offre de 35 000 FCFA a été acceptée',
    type: 'OFFER_ACCEPTED',
    link: '/messages?id=22',
    isRead: true,
    createdAt: '2026-12-05T10:15:00Z',
  },
  {
    id: 3,
    title: 'Commande expédiée',
    message: 'Votre colis #108 est en route',
    type: 'ORDER_SHIPPED',
    link: '/orders/108',
    isRead: false,
    createdAt: '2026-12-04T15:00:00Z',
  },
  {
    id: 4,
    title: 'Paiement reçu',
    message: 'Séquestre activé',
    type: 'PAYMENT_CONFIRMED',
    isRead: true,
    createdAt: '2026-12-03T09:00:00Z',
  },
  {
    id: 5,
    title: 'Bienvenue sur ReVibe FliP',
    message: 'Complétez votre profil',
    type: 'SYSTEM_INFO',
    link: '/users/99',
    isRead: true,
    createdAt: '2026-12-01T08:00:00Z',
  },
];

test('classifyNotification : classe correctement messages, commandes et système', () => {
  assert.equal(classifyNotification(SAMPLE_NOTIFICATIONS[0]), 'messages');
  assert.equal(classifyNotification(SAMPLE_NOTIFICATIONS[1]), 'messages');
  assert.equal(classifyNotification(SAMPLE_NOTIFICATIONS[2]), 'orders');
  assert.equal(classifyNotification(SAMPLE_NOTIFICATIONS[3]), 'orders');
  assert.equal(classifyNotification(SAMPLE_NOTIFICATIONS[4]), 'system');
});

test('resolveNotificationLink : ouvre directement la conversation ou la commande cible', () => {
  assert.equal(resolveNotificationLink(SAMPLE_NOTIFICATIONS[0]), '/messages?id=14');
  assert.equal(resolveNotificationLink(SAMPLE_NOTIFICATIONS[1]), '/messages?id=22');
  assert.equal(resolveNotificationLink(SAMPLE_NOTIFICATIONS[2]), '/orders/108');
  assert.equal(resolveNotificationLink(SAMPLE_NOTIFICATIONS[3]), '/profile?tab=orders');
  assert.equal(resolveNotificationLink(SAMPLE_NOTIFICATIONS[4]), '/profile');
  assert.equal(
    resolveNotificationLink({ type: 'NEW_MESSAGE', link: '/messages/42' }),
    '/messages?id=42'
  );
  assert.equal(
    resolveNotificationLink({ type: 'NEW_MESSAGE', link: undefined }),
    '/messages'
  );
});

test('filterNotifications : filtre par catégorie et non-lues', () => {
  assert.equal(filterNotifications(SAMPLE_NOTIFICATIONS, 'all').length, 5);
  assert.deepEqual(
    filterNotifications(SAMPLE_NOTIFICATIONS, 'unread').map((n) => n.id),
    [1, 3]
  );
  assert.deepEqual(
    filterNotifications(SAMPLE_NOTIFICATIONS, 'messages').map((n) => n.id),
    [1, 2]
  );
  assert.deepEqual(
    filterNotifications(SAMPLE_NOTIFICATIONS, 'orders').map((n) => n.id),
    [3, 4]
  );
});

test('groupNotificationsByRecency : sépare aujourd’hui et plus anciennes', () => {
  const now = new Date('2026-12-05T19:00:00Z');
  const grouped = groupNotificationsByRecency(SAMPLE_NOTIFICATIONS, now);
  assert.deepEqual(
    grouped.today.map((n) => n.id),
    [1, 2]
  );
  assert.deepEqual(
    grouped.earlier.map((n) => n.id),
    [3, 4, 5]
  );
});

test('classifyNotification et resolveNotificationLink : gèrent les notifications finance Wave', () => {
  assert.equal(classifyNotification({ type: 'PAYMENT_PENDING_VERIFICATION', link: '/orders/42' }), 'orders');
  assert.equal(classifyNotification({ type: 'PAYOUT_COMPLETED', link: '/finance?tab=payouts' }), 'orders');
  assert.equal(classifyNotification({ type: 'DISPUTE_OPENED', link: '/finance?tab=disputes' }), 'orders');
  assert.equal(classifyNotification({ type: 'REFUND_AUTHORIZED', link: '/finance?tab=refunds' }), 'orders');
  assert.equal(
    resolveNotificationLink({ type: 'PAYOUT_PENDING', link: '/finance?tab=payouts' }),
    '/finance?tab=payouts'
  );
});
