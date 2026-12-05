import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, ChevronRight, MessageSquare, Package } from 'lucide-react';
import { Notification } from '../../types';
import { Modal } from './Modal';
import {
  classifyNotification,
  filterNotifications,
  formatNotificationRelativeTime,
  groupNotificationsByRecency,
  NotificationFilter,
} from '../../utils/notificationHelpers';

interface NotificationsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: Notification[];
  unreadCount: number;
  onSelectNotification: (notif: Notification) => void;
  onMarkAllRead: () => void;
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  isOpen,
  onClose,
  notifications,
  unreadCount,
  onSelectNotification,
  onMarkAllRead,
}) => {
  const [activeFilter, setActiveFilter] = useState<NotificationFilter>('all');

  const counts = useMemo(
    () => ({
      all: notifications.length,
      unread: notifications.filter((n) => !n.isRead).length,
      orders: notifications.filter((n) => classifyNotification(n) === 'orders').length,
      messages: notifications.filter((n) => classifyNotification(n) === 'messages').length,
    }),
    [notifications]
  );

  const filtered = useMemo(
    () => filterNotifications(notifications, activeFilter),
    [notifications, activeFilter]
  );

  const grouped = useMemo(() => groupNotificationsByRecency(filtered), [filtered]);

  const filters: { id: NotificationFilter; label: string; count: number }[] = [
    { id: 'all', label: 'Toutes', count: counts.all },
    { id: 'unread', label: 'Non lues', count: counts.unread },
    { id: 'orders', label: 'Commandes', count: counts.orders },
    { id: 'messages', label: 'Messages & Offres', count: counts.messages },
  ];

  const renderNotificationItem = (notif: Notification) => {
    const category = classifyNotification(notif);
    const ctaLabel =
      category === 'messages'
        ? 'Ouvrir la discussion'
        : category === 'orders'
        ? 'Voir la commande'
        : 'Ouvrir';

    return (
      <button
        key={notif.id}
        type="button"
        onClick={() => onSelectNotification(notif)}
        className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
          notif.isRead
            ? 'bg-white border-slate-100 hover:border-purple-200 hover:bg-purple-50/30'
            : 'bg-purple-50/60 border-purple-200/80 hover:bg-purple-50'
        }`}
      >
        <div
          className={`mt-0.5 w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            category === 'messages'
              ? 'bg-purple-100 text-purple-700'
              : category === 'orders'
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-slate-100 text-slate-600'
          }`}
        >
          {category === 'messages' ? (
            <MessageSquare className="w-4 h-4" />
          ) : category === 'orders' ? (
            <Package className="w-4 h-4" />
          ) : (
            <Bell className="w-4 h-4" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {!notif.isRead && (
                <span
                  className="w-2 h-2 rounded-full bg-purple-700 shrink-0"
                  aria-label="Non lue"
                />
              )}
              <p
                className={`text-xs truncate ${
                  notif.isRead ? 'font-bold text-slate-800' : 'font-black text-slate-950'
                }`}
              >
                {notif.title}
              </p>
            </div>
            <span className="text-[10px] font-medium text-slate-400 shrink-0">
              {formatNotificationRelativeTime(notif.createdAt)}
            </span>
          </div>

          <p className="text-xs text-slate-600 line-clamp-2 mt-1 leading-relaxed">
            {notif.message}
          </p>

          <span className="inline-flex items-center gap-1 mt-2 text-[11px] font-bold text-purple-700">
            <span>{ctaLabel}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </button>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Notifications"
      subtitle={
        unreadCount > 0
          ? `${unreadCount} non lue${unreadCount > 1 ? 's' : ''}`
          : 'Toutes vos notifications sont à jour'
      }
      icon={<Bell className="w-5 h-5" />}
      maxWidthClassName="max-w-lg"
      headerActions={
        unreadCount > 0 ? (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-[11px] font-bold transition-colors cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Tout lire</span>
          </button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {/* Filtres par catégorie */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {filters.map((f) => {
            const isActive = activeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFilter(f.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-purple-700 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                <span>{f.label}</span>
                {f.count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                    }`}
                  >
                    {f.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Liste classée */}
        {filtered.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <Bell className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-700">Aucune notification ici</p>
            <p className="text-xs text-slate-500">
              {activeFilter === 'all'
                ? 'Vos alertes de commandes, messages et offres apparaîtront ici.'
                : 'Essayez un autre filtre pour consulter vos autres notifications.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {grouped.today.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 px-1">
                  Aujourd’hui
                </p>
                <div className="space-y-2">{grouped.today.map(renderNotificationItem)}</div>
              </div>
            )}

            {grouped.earlier.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 px-1">
                  Plus anciennes
                </p>
                <div className="space-y-2">{grouped.earlier.map(renderNotificationItem)}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
