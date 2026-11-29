/**
 * Contexte de Notifications Temps Réel Mobile ReVibe FliP (US-26)
 *
 * Aligné sur le centre de notifications Web (Navbar.tsx) :
 * - Charge les notifications (`GET /api/notifications`) et le compteur (`GET /api/notifications/unread-count`)
 * - S'abonne en temps réel via STOMP à `/topic/user.{userId}.notifications`
 * - Remet le compteur à zéro et appelle `PUT /api/notifications/read-all` à l'ouverture du panneau
 * - Marque une alerte individuelle comme lue via `PUT /api/notifications/{id}/read`
 */

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useAuth } from './AuthContext';
import { notificationService } from '../services/notificationService';
import { createStompClient } from '../services/wsClient';
import { mergeIncomingNotification } from '../utils/notificationHelpers';
import type { AppNotification } from '../types';

interface NotificationContextType {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  isPanelOpen: boolean;
  openPanel: () => void;
  closePanel: () => void;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: number) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType>({
  notifications: [],
  unreadCount: 0,
  loading: false,
  isPanelOpen: false,
  openPanel: () => {},
  closePanel: () => {},
  refreshNotifications: async () => {},
  markNotificationRead: async () => {},
  markAllAsRead: async () => {},
});

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated, token } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(false);

  const isPanelOpenRef = useRef(false);

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated || !user?.id) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    setLoading(true);
    try {
      const [list, count] = await Promise.all([
        notificationService.getAll(),
        notificationService.getUnreadCount(),
      ]);
      setNotifications(list);
      setUnreadCount(typeof count === 'number' && !Number.isNaN(count) ? count : 0);
    } catch {
      // Conserver l'état courant en cas d'erreur réseau transitoire
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.id]);

  const markAllAsRead = useCallback(async () => {
    if (!isAuthenticated) return;
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await notificationService.markAllAsRead();
    } catch {
      // Ignorer erreur réseau transitoire
    }
  }, [isAuthenticated]);

  const markNotificationRead = useCallback(
    async (id: number) => {
      if (!isAuthenticated) return;
      let wasUnread = false;
      setNotifications((prev) =>
        prev.map((item) => {
          if (item.id === id) {
            if (!item.isRead) wasUnread = true;
            return { ...item, isRead: true };
          }
          return item;
        })
      );
      if (wasUnread) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
      try {
        await notificationService.markAsRead(id);
      } catch {
        // Ignorer erreur réseau transitoire
      }
    },
    [isAuthenticated]
  );

  const openPanel = useCallback(() => {
    isPanelOpenRef.current = true;
    setIsPanelOpen(true);

    if (unreadCount > 0) {
      markAllAsRead();
    } else {
      refreshNotifications();
    }
  }, [unreadCount, markAllAsRead, refreshNotifications]);

  const closePanel = useCallback(() => {
    isPanelOpenRef.current = false;
    setIsPanelOpen(false);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !user?.id || !token) {
      setNotifications([]);
      setUnreadCount(0);
      setIsPanelOpen(false);
      isPanelOpenRef.current = false;
      return;
    }

    refreshNotifications();

    const client = createStompClient((stomp) => {
      stomp.subscribe(`/topic/user.${user.id}.notifications`, (frame) => {
        try {
          const incoming: AppNotification = JSON.parse(frame.body);
          if (!incoming || typeof incoming.id !== 'number') return;

          if (isPanelOpenRef.current) {
            setNotifications((prev) =>
              mergeIncomingNotification(prev, { ...incoming, isRead: true })
            );
            notificationService.markAsRead(incoming.id).catch(() => {});
          } else {
            setNotifications((prev) => mergeIncomingNotification(prev, incoming));
            setUnreadCount((prev) => prev + 1);
          }
        } catch {
          // Ignorer les trames malformées
        }
      });
    });

    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        refreshNotifications();
      }
    });

    return () => {
      appStateSub.remove();
      client?.deactivate();
    };
  }, [isAuthenticated, user?.id, token, refreshNotifications]);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        isPanelOpen,
        openPanel,
        closePanel,
        refreshNotifications,
        markNotificationRead,
        markAllAsRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => useContext(NotificationContext);
