/**
 * Service de Notifications In-App Mobile ReVibe FliP (US-26)
 *
 * Branche les endpoints REST backend :
 * - GET /api/notifications
 * - GET /api/notifications/unread-count
 * - PUT /api/notifications/read-all
 * - PUT /api/notifications/{id}/read
 */

import api from '../api';
import type { AppNotification } from '../types';

export const notificationService = {
  getAll: async (): Promise<AppNotification[]> => {
    const res = await api.get('/notifications');
    return res.data?.data || [];
  },

  getUnreadCount: async (): Promise<number> => {
    const res = await api.get('/notifications/unread-count');
    return Number(res.data?.data ?? 0);
  },

  markAllAsRead: async (): Promise<void> => {
    await api.put('/notifications/read-all');
  },

  markAsRead: async (id: number): Promise<void> => {
    await api.put(`/notifications/${id}/read`);
  },
};

export default notificationService;
