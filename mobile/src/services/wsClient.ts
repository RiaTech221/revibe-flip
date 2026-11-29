/**
 * Client WebSocket / STOMP 1.2 natif pour ReVibe FliP Mobile (React Native / Expo)
 */

import { API_BASE_URL, getAuthToken } from '../api';
import {
  buildWsUrlFromApiBase,
  MobileStompClient,
  StompFrame,
  StompSubscription,
} from './stompCore';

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
