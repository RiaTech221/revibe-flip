import { Client, IMessage, StompSubscription } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { API_BASE_URL, getAccessToken } from './httpClient';

export const getWsUrl = (): string => {
  // API_BASE_URL peut être relative (« /api ») en dev via le proxy Vite :
  // dans ce cas on préfixe par l'origine de la page pour obtenir une URL WS absolue.
  const base = API_BASE_URL.replace(/\/api\/?$/, '') || window.location.origin;
  return `${base}/ws`;
};

export const createStompClient = (onConnectCallback: (client: Client) => void): Client | null => {
  const token = getAccessToken();
  if (!token) return null;

  const client = new Client({
    webSocketFactory: () => new SockJS(getWsUrl()),
    connectHeaders: {
      Authorization: `Bearer ${token}`,
    },
    beforeConnect: () => {
      const freshToken = getAccessToken();
      if (freshToken) {
        client.connectHeaders = { Authorization: `Bearer ${freshToken}` };
      }
    },
    reconnectDelay: 5000,
    onConnect: () => {
      onConnectCallback(client);
    },
  });

  client.activate();
  return client;
};

export type { Client, IMessage, StompSubscription };
