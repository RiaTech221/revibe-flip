/**
 * Contexte de Messagerie Temps Réel Mobile ReVibe FliP (US-14 / US-15)
 *
 * Aligné sur le comportement Web (Navbar + MessagesPage) :
 * - Maintient le compteur global de messages non lus (`unreadCount`)
 * - S'abonne en temps réel via STOMP à `/topic/user.{userId}.notifications`
 * - Incrémente le compteur en temps réel lorsqu'un nouveau message arrive dans une conversation fermée
 * - Permet aux écrans (`ChatScreen`, `MessagesScreen`, `TabNavigator`) de rester synchronisés
 */

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useAuth } from './AuthContext';
import { chatService } from '../services/chatService';
import { createStompClient } from '../services/wsClient';
import { shouldIncrementUnreadForNotification } from '../utils/messagingHelpers';

interface RealtimeNotification {
  id?: number;
  type?: string;
  title?: string;
  message?: string;
  link?: string;
}

interface MessagingContextType {
  unreadCount: number;
  activeConversationId: number | null;
  lastIncomingMessageAt: number;
  setActiveConversationId: (conversationId: number | null) => void;
  refreshUnreadCount: () => Promise<void>;
  markConversationRead: (conversationId: number) => Promise<void>;
}

const MessagingContext = createContext<MessagingContextType>({
  unreadCount: 0,
  activeConversationId: null,
  lastIncomingMessageAt: 0,
  setActiveConversationId: () => {},
  refreshUnreadCount: async () => {},
  markConversationRead: async () => {},
});

export const MessagingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated, token } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeConversationId, setActiveConversationIdState] = useState<number | null>(null);
  const [lastIncomingMessageAt, setLastIncomingMessageAt] = useState(0);

  const activeConversationIdRef = useRef<number | null>(null);

  const setActiveConversationId = useCallback((conversationId: number | null) => {
    activeConversationIdRef.current = conversationId;
    setActiveConversationIdState(conversationId);
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    if (!isAuthenticated || !user?.id) {
      setUnreadCount(0);
      return;
    }
    try {
      const count = await chatService.getUnreadCount();
      setUnreadCount(typeof count === 'number' && !Number.isNaN(count) ? count : 0);
    } catch {
      // Conserver le compteur actuel en cas d'erreur réseau transitoire
    }
  }, [isAuthenticated, user?.id]);

  const markConversationRead = useCallback(
    async (conversationId: number) => {
      if (!isAuthenticated || !conversationId) return;
      try {
        await chatService.markAsRead(conversationId);
      } catch {
        // Ignorer si déjà lu ou erreur réseau transitoire
      } finally {
        await refreshUnreadCount();
      }
    },
    [isAuthenticated, refreshUnreadCount]
  );

  useEffect(() => {
    if (!isAuthenticated || !user?.id || !token) {
      setUnreadCount(0);
      return;
    }

    refreshUnreadCount();

    const client = createStompClient((stomp) => {
      stomp.subscribe(`/topic/user.${user.id}.notifications`, (frame) => {
        try {
          const notif: RealtimeNotification = JSON.parse(frame.body);
          if (notif.type === 'NEW_MESSAGE') {
            if (
              shouldIncrementUnreadForNotification(
                notif.type,
                notif.link,
                activeConversationIdRef.current
              )
            ) {
              setUnreadCount((prev) => prev + 1);
            }
            setLastIncomingMessageAt(Date.now());
          }
        } catch {
          // Ignorer les trames malformées
        }
      });
    });

    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        refreshUnreadCount();
      }
    });

    return () => {
      appStateSub.remove();
      client?.deactivate();
    };
  }, [isAuthenticated, user?.id, token, refreshUnreadCount]);

  return (
    <MessagingContext.Provider
      value={{
        unreadCount,
        activeConversationId,
        lastIncomingMessageAt,
        setActiveConversationId,
        refreshUnreadCount,
        markConversationRead,
      }}
    >
      {children}
    </MessagingContext.Provider>
  );
};

export const useMessaging = () => useContext(MessagingContext);
