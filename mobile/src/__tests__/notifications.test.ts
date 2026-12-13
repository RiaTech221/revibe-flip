import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatNotificationRelativeTime,
  mergeIncomingNotification,
  resolveNotificationTarget,
} from '../utils/notificationHelpers.ts';
import { MobileStompClient, encodeStompFrame } from '../services/stompCore.ts';

class MockWebSocket {
  public url: string;
  public readyState = 0;
  public sentFrames: string[] = [];
  public closed = false;
  public onopen: (() => void) | null = null;
  public onmessage: ((event: { data: string }) => void) | null = null;
  public onerror: (() => void) | null = null;
  public onclose: (() => void) | null = null;

  constructor(url: string) {
    this.url = url;
  }

  send(data: string) {
    this.sentFrames.push(data);
  }

  close() {
    this.closed = true;
    this.readyState = 3;
    if (this.onclose) this.onclose();
  }

  simulateOpen() {
    this.readyState = 1;
    if (this.onopen) this.onopen();
  }

  simulateMessage(raw: string) {
    if (this.onmessage) this.onmessage({ data: raw });
  }
}

test('US-26 : resolveNotificationTarget redirige vers OrderDetailScreen ou ChatScreen selon le lien', () => {
  assert.deepEqual(
    resolveNotificationTarget({ type: 'PAYMENT_CONFIRMED', link: '/orders/42' }),
    { screen: 'OrderDetail', params: { orderId: 42 } }
  );

  assert.deepEqual(
    resolveNotificationTarget({ type: 'ORDER_CREATED', link: '/seller/orders/77' }),
    { screen: 'OrderDetail', params: { orderId: 77 } }
  );

  assert.deepEqual(
    resolveNotificationTarget({ type: 'NEW_MESSAGE', link: '/messages/15' }),
    { screen: 'Chat', params: { conversationId: 15 } }
  );

  assert.deepEqual(
    resolveNotificationTarget({ type: 'NEW_OFFER', link: '/messages?conversation=88' }),
    { screen: 'Chat', params: { conversationId: 88 } }
  );

  assert.deepEqual(
    resolveNotificationTarget({ type: 'NEW_MESSAGE', link: '/messages?id=91' }),
    { screen: 'Chat', params: { conversationId: 91 } }
  );

  assert.deepEqual(
    resolveNotificationTarget({ type: 'SYSTEM', link: '/product/33' }),
    { screen: 'ProductDetail', params: { id: 33 } }
  );

  // Fallbacks sans identifiant
  assert.deepEqual(
    resolveNotificationTarget({ type: 'NEW_MESSAGE', link: null }),
    { screen: 'MainTabs', params: { screen: 'Messages' } }
  );
  assert.deepEqual(
    resolveNotificationTarget({ type: 'DELIVERY_STATUS_CHANGED', link: '' }),
    { screen: 'MainTabs', params: { screen: 'Profil' } }
  );
});

test('US-26 : formatNotificationRelativeTime formate les dates récentes en français', () => {
  const now = new Date('2026-11-29T12:00:00Z').getTime();
  assert.equal(formatNotificationRelativeTime('2026-11-29T11:59:40Z', now), "À l'instant");
  assert.equal(formatNotificationRelativeTime('2026-11-29T11:45:00Z', now), 'Il y a 15 min');
  assert.equal(formatNotificationRelativeTime('2026-11-29T09:00:00Z', now), 'Il y a 3 h');
  assert.equal(formatNotificationRelativeTime(null, now), '');
});

test('US-26 : mergeIncomingNotification ajoute en tête sans doublon', () => {
  const existing = [
    { id: 2, title: 'Ancienne', message: 'msg', type: 'SYSTEM', isRead: true, createdAt: '2026-11-29T10:00:00Z' },
    { id: 1, title: 'Plus ancienne', message: 'msg', type: 'SYSTEM', isRead: true, createdAt: '2026-11-29T09:00:00Z' },
  ];
  const incoming = {
    id: 3,
    title: 'Nouvelle commande',
    message: 'Paiement confirmé',
    type: 'PAYMENT_CONFIRMED',
    link: '/orders/42',
    isRead: false,
    createdAt: '2026-11-29T11:00:00Z',
  };

  const merged = mergeIncomingNotification(existing, incoming);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, 3);

  // Réception en double du même id -> pas de doublon
  const deduped = mergeIncomingNotification(merged, incoming);
  assert.equal(deduped.length, 3);
});

test('US-26 : réception temps réel sur /topic/user.{userId}.notifications via STOMP', () => {
  let mockSocket: MockWebSocket | null = null;
  const received: any[] = [];

  const client = new MobileStompClient(
    (stomp) => {
      stomp.subscribe('/topic/user.12.notifications', (frame) => {
        received.push(JSON.parse(frame.body));
      });
    },
    {
      wsUrl: 'wss://api.revibeflip.tech/ws',
      getToken: () => 'jwt-token',
      heartbeatMs: 0,
      reconnectDelayMs: 60000,
      webSocketFactory: (url) => {
        mockSocket = new MockWebSocket(url);
        return mockSocket as unknown as WebSocket;
      },
    }
  );

  client.activate();
  mockSocket!.simulateOpen();
  mockSocket!.simulateMessage(encodeStompFrame('CONNECTED', { version: '1.2' }));

  mockSocket!.simulateMessage(
    encodeStompFrame(
      'MESSAGE',
      { subscription: 'sub-1', destination: '/topic/user.12.notifications' },
      JSON.stringify({
        id: 501,
        title: 'Paiement reçu',
        message: 'Commande #RF-100 payée sous séquestre',
        type: 'PAYMENT_CONFIRMED',
        link: '/orders/100',
        isRead: false,
        createdAt: '2026-11-29T12:00:00Z',
      })
    )
  );

  assert.equal(received.length, 1);
  assert.equal(received[0].id, 501);
  assert.deepEqual(resolveNotificationTarget(received[0]), {
    screen: 'OrderDetail',
    params: { orderId: 100 },
  });

  client.deactivate();
});
