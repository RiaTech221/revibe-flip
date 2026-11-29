/**
 * Client WebSocket / STOMP 1.2 natif pour ReVibe FliP Mobile (React Native / Expo)
 *
 * Aligné sur le client Web (frontend/src/services/wsClient.ts) :
 * - Se connecte au endpoint natif `/ws` du backend Spring Boot
 * - Authentifie la session STOMP via le header `Authorization: Bearer <token>`
 * - Gère les abonnements `/topic/...`, les heartbeats et la reconnexion automatique
 */

import { API_BASE_URL, getAuthToken } from '../api';
import { buildWsUrlFromApiBase } from '../utils/messagingHelpers';
import { MobileStompClient, StompFrame, StompSubscription } from './stompCore';

export type { StompFrame, StompSubscription };
export { MobileStompClient };

export const getWsUrl = (): string => buildWsUrlFromApiBase(API_BASE_URL);

export const createStompClient = (
  onConnectCallback: (client: MobileStompClient) => void
): MobileStompClient | null => {
  const token = getAuthToken();
  if (!token) return null;

  const client = new MobileStompClient(onConnectCallback, {
    wsUrl: getWsUrl(),
    getToken: getAuthToken,
  });
  client.activate();
  return client;
};
