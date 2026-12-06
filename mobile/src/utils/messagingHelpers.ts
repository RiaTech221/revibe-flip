/**
 * Utilitaires purs de messagerie mobile ReVibe FliP (US-14 / US-15)
 *
 * Partagés entre MessagingContext, ChatScreen et ChatProductBanner pour garantir
 * un comportement déterministe et testable unitairement.
 */

import type { Message } from '../types';

export function buildWsUrlFromApiBase(apiBaseUrl: string): string {
  const base = apiBaseUrl.replace(/\/api\/?$/, '');
  const wsBase = base.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
  return `${wsBase}/ws`;
}

export function extractConversationIdFromLink(link?: string): number | null {
  if (!link) return null;
  const trimmed = link.trim();
  const pathMatch = trimmed.match(/\/messages\/(\d+)/);
  if (pathMatch) {
    const parsed = parseInt(pathMatch[1], 10);
    return Number.isNaN(parsed) ? null : parsed;
  }
  const queryMatch = trimmed.match(/[?&](?:id|conversation)=(\d+)/);
  if (queryMatch) {
    const parsed = parseInt(queryMatch[1], 10);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

export function shouldIncrementUnreadForNotification(
  notifType: string | undefined,
  notifLink: string | undefined,
  activeConversationId: number | null
): boolean {
  if (notifType !== 'NEW_MESSAGE') return false;
  const notifConvId = extractConversationIdFromLink(notifLink);
  const isConversationOpen = notifConvId !== null && activeConversationId === notifConvId;
  return !isConversationOpen;
}

export function appendUniqueMessage(messages: Message[], incoming: Message): Message[] {
  return messages.some((m) => m.id === incoming.id) ? messages : [...messages, incoming];
}

export function applyReadReceiptToMessages(
  messages: Message[],
  readerId: number,
  currentUserId?: number
): Message[] {
  if (!currentUserId || readerId === currentUserId) {
    return messages;
  }
  return messages.map((m) =>
    m.senderId === currentUserId ? { ...m, isRead: true, read: true } : m
  );
}

export function formatProductBannerPrice(price?: string | number | null): string | null {
  if (price === undefined || price === null || price === '') return null;
  if (typeof price === 'number') {
    return `${Math.round(price).toLocaleString('fr-FR')} FCFA`;
  }
  const trimmed = price.trim();
  if (!trimmed) return null;
  const numeric = Number(trimmed);
  if (!Number.isNaN(numeric)) {
    return `${Math.round(numeric).toLocaleString('fr-FR')} FCFA`;
  }
  return trimmed;
}
