import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MobileStompClient,
  encodeStompFrame,
  parseStompFrames,
} from '../services/stompCore.ts';
import {
  applyReadReceiptToMessages,
  buildWsUrlFromApiBase,
  extractConversationIdFromLink,
  formatProductBannerPrice,
  shouldIncrementUnreadForNotification,
} from '../utils/messagingHelpers.ts';

class MockWebSocket {
  public url: string;
  public readyState = 0; // CONNECTING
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
    this.readyState = 3; // CLOSED
    if (this.onclose) this.onclose();
  }

  simulateOpen() {
    this.readyState = 1; // OPEN
    if (this.onopen) this.onopen();
  }

  simulateMessage(raw: string) {
    if (this.onmessage) this.onmessage({ data: raw });
  }
}

test('buildWsUrlFromApiBase convertit http/https en ws/wss sur /ws', () => {
  assert.equal(buildWsUrlFromApiBase('http://localhost:8080/api'), 'ws://localhost:8080/ws');
  assert.equal(buildWsUrlFromApiBase('https://api.revibeflip.tech/api/'), 'wss://api.revibeflip.tech/ws');
  assert.equal(buildWsUrlFromApiBase('http://10.0.2.2:8080/api'), 'ws://10.0.2.2:8080/ws');
});

test('encodeStompFrame et parseStompFrames encodent et décodent plusieurs trames STOMP', () => {
  const f1 = encodeStompFrame('MESSAGE', { destination: '/topic/conversations/12', subscription: 'sub-1' }, '{"id":1}');
  const f2 = encodeStompFrame('MESSAGE', { destination: '/topic/conversations/12/read', subscription: 'sub-2' }, '{"conversationId":12,"readerId":9}');

  const parsed = parseStompFrames(`${f1}\n${f2}`);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].command, 'MESSAGE');
  assert.equal(parsed[0].headers.destination, '/topic/conversations/12');
  assert.equal(parsed[0].body, '{"id":1}');
  assert.equal(parsed[1].headers.subscription, 'sub-2');
  assert.equal(parsed[1].body, '{"conversationId":12,"readerId":9}');
});

test('MobileStompClient s authentifie en JWT, reçoit messages et accusés de lecture temps réel', () => {
  let mockSocket: MockWebSocket | null = null;
  const receivedMessages: any[] = [];
  const receivedReads: any[] = [];

  const client = new MobileStompClient(
    (stomp) => {
      stomp.subscribe('/topic/conversations/42', (frame) => {
        receivedMessages.push(JSON.parse(frame.body));
      });
      stomp.subscribe('/topic/conversations/42/read', (frame) => {
        receivedReads.push(JSON.parse(frame.body));
      });
    },
    {
      wsUrl: 'wss://api.revibeflip.tech/ws',
      getToken: () => 'jwt-test-token',
      heartbeatMs: 0,
      reconnectDelayMs: 60000,
      webSocketFactory: (url) => {
        mockSocket = new MockWebSocket(url);
        return mockSocket as unknown as WebSocket;
      },
    }
  );

  client.activate();
  assert.ok(mockSocket, 'MockWebSocket doit être instancié');
  assert.equal(mockSocket!.url, 'wss://api.revibeflip.tech/ws');

  // Connexion ouverte -> envoi CONNECT avec Bearer JWT
  mockSocket!.simulateOpen();
  assert.equal(mockSocket!.sentFrames.length, 1);
  assert.match(mockSocket!.sentFrames[0], /^CONNECT\n/);
  assert.match(mockSocket!.sentFrames[0], /Authorization:Bearer jwt-test-token/);

  // Serveur répond CONNECTED -> client s'abonne aux deux topics
  mockSocket!.simulateMessage(encodeStompFrame('CONNECTED', { version: '1.2' }));
  assert.equal(mockSocket!.sentFrames.length, 3);
  assert.match(mockSocket!.sentFrames[1], /destination:\/topic\/conversations\/42\n/);
  assert.match(mockSocket!.sentFrames[2], /destination:\/topic\/conversations\/42\/read\n/);

  // Réception d'un message temps réel
  mockSocket!.simulateMessage(
    encodeStompFrame(
      'MESSAGE',
      { subscription: 'sub-1', destination: '/topic/conversations/42' },
      JSON.stringify({ id: 101, senderId: 7, content: 'Disponible ?', isRead: false })
    )
  );
  assert.equal(receivedMessages.length, 1);
  assert.equal(receivedMessages[0].content, 'Disponible ?');

  // Réception d'un accusé de lecture temps réel (✓ grise -> ✓✓ mauve)
  mockSocket!.simulateMessage(
    encodeStompFrame(
      'MESSAGE',
      { subscription: 'sub-2', destination: '/topic/conversations/42/read' },
      JSON.stringify({ conversationId: 42, readerId: 7 })
    )
  );
  assert.equal(receivedReads.length, 1);
  assert.deepEqual(receivedReads[0], { conversationId: 42, readerId: 7 });

  // Déconnexion propre -> envoi DISCONNECT
  client.deactivate();
  assert.equal(mockSocket!.closed, true);
  assert.match(mockSocket!.sentFrames[mockSocket!.sentFrames.length - 1], /^DISCONNECT\n/);
});

test('US-14/15 : compteur non lus incrémenté uniquement quand la conversation est fermée', () => {
  assert.equal(extractConversationIdFromLink('/messages/42'), 42);
  assert.equal(extractConversationIdFromLink('/messages?conversation=42'), 42);
  assert.equal(extractConversationIdFromLink('/messages?id=42'), 42);
  assert.equal(extractConversationIdFromLink('/orders/10'), null);

  // Conversation fermée (activeConversationId = null ou autre conversation) -> incrémente
  assert.equal(shouldIncrementUnreadForNotification('NEW_MESSAGE', '/messages/42', null), true);
  assert.equal(shouldIncrementUnreadForNotification('NEW_MESSAGE', '/messages/42', 99), true);

  // Conversation déjà ouverte -> ne pas incrémenter
  assert.equal(shouldIncrementUnreadForNotification('NEW_MESSAGE', '/messages/42', 42), false);

  // Autre type de notification -> ne pas incrémenter le compteur messages
  assert.equal(shouldIncrementUnreadForNotification('ORDER_PAID', '/orders/10', null), false);
});

test('US-14/15 : coches de statut passent de ✓ grise (isRead=false) à ✓✓ mauve (isRead=true) à la lecture', () => {
  const initialMessages = [
    { id: 1, senderId: 10, senderName: 'Moi', content: 'Bonjour', sentAt: '2026-11-29T01:00:00Z', isRead: false },
    { id: 2, senderId: 20, senderName: 'Vendeur', content: 'Salut', sentAt: '2026-11-29T01:01:00Z', isRead: false },
  ];

  // Si c'est moi qui lis, mes propres messages envoyés restent non lus par le destinataire
  const afterMyOwnRead = applyReadReceiptToMessages(initialMessages, 10, 10);
  assert.equal(afterMyOwnRead[0].isRead, false);

  // Si le destinataire (20) lit, mes messages passent à isRead = true (double coche mauve ✓✓)
  const afterOtherRead = applyReadReceiptToMessages(initialMessages, 20, 10);
  assert.equal(afterOtherRead[0].isRead, true);
  assert.equal(afterOtherRead[0].read, true);
  assert.equal(afterOtherRead[1].isRead, false);
});

test('US-14/15 : formatage du prix dans la carte produit en tête du fil', () => {
  assert.equal(formatProductBannerPrice('25000 FCFA'), '25000 FCFA');
  assert.match(formatProductBannerPrice(25000) || '', /25[\s\u00a0\u202f]000 FCFA/);
  assert.match(formatProductBannerPrice('15000') || '', /15[\s\u00a0\u202f]000 FCFA/);
  assert.equal(formatProductBannerPrice(null), null);
  assert.equal(formatProductBannerPrice(''), null);
});
