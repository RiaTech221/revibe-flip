/**
 * Composant Messagerie & Négociation : ConversationSidebar
 *
 * Liste des discussions avec recherche, filtre non-lus, badges et horodatage clair (US-43).
 */

import React, { useMemo, useState } from 'react';
import { Conversation, User } from '../../types';
import { RefreshCw, Search, X } from 'lucide-react';
import { formatImageUrl } from '../../utils/imageUrl';
import { formatNotificationRelativeTime } from '../../utils/notificationHelpers';

interface ConversationSidebarProps {
  conversations: Conversation[];
  activeConversation: Conversation | null;
  onSelectConversation: (conv: Conversation) => void;
  onRefresh: () => void;
  loading: boolean;
  currentUser: User | null;
  className?: string;
}

export const ConversationSidebar: React.FC<ConversationSidebarProps> = ({
  conversations,
  activeConversation,
  onSelectConversation,
  onRefresh,
  loading,
  currentUser,
  className = '',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'unread'>('all');

  const totalUnread = useMemo(
    () => conversations.reduce((sum, conv) => sum + (conv.unreadCount || 0), 0),
    [conversations]
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filterMode === 'unread' && !(c.unreadCount > 0)) return false;
      if (!q) return true;
      const otherUser = c.buyer?.id === currentUser?.id ? c.seller : c.buyer;
      return (
        (otherUser?.fullName || '').toLowerCase().includes(q) ||
        (c.productTitle || '').toLowerCase().includes(q) ||
        (c.lastMessagePreview || '').toLowerCase().includes(q)
      );
    });
  }, [conversations, filterMode, searchQuery, currentUser?.id]);

  return (
    <div
      className={`md:col-span-4 md:border-r border-slate-200/80 flex-col bg-white min-h-0 ${
        className || 'flex'
      }`}
    >
      {/* En-tête + Recherche + Filtre Non lus */}
      <div className="p-4 border-b border-slate-100 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-black text-xs text-slate-900 uppercase tracking-wider">
              Discussions ({conversations.length})
            </h3>
            {totalUnread > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-purple-700 text-white text-[10px] font-black">
                {totalUnread > 99 ? '99+' : totalUnread} non lu{totalUnread > 1 ? 's' : ''}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="p-1.5 rounded-xl text-slate-400 hover:text-purple-700 hover:bg-purple-50 transition-colors cursor-pointer"
            title="Rafraîchir les discussions"
            aria-label="Rafraîchir les discussions"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Recherche rapide */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un vendeur, un article..."
            aria-label="Rechercher dans vos discussions"
            className="w-full pl-8 pr-8 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-purple-700"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Effacer la recherche"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filtre Toutes / Non lues */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
              filterMode === 'all'
                ? 'bg-purple-700 text-white shadow-2xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            Toutes
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('unread')}
            className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
              filterMode === 'unread'
                ? 'bg-purple-700 text-white shadow-2xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            Non lues {totalUnread > 0 ? `(${totalUnread})` : ''}
          </button>
        </div>
      </div>

      {/* Liste des conversations */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {loading ? (
          <div className="p-4 space-y-3" aria-label="Chargement des discussions">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 p-2">
                <div className="w-10 h-10 rounded-full bg-slate-200/70 motion-safe:animate-pulse shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-2/3 rounded bg-slate-200/70 motion-safe:animate-pulse" />
                  <div className="h-2.5 w-4/5 rounded bg-slate-100 motion-safe:animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 space-y-2">
            <p className="font-bold text-slate-700">
              {conversations.length === 0
                ? 'Aucune discussion en cours'
                : 'Aucune discussion ne correspond à ce filtre'}
            </p>
            <p className="text-[11px] text-slate-400">
              {conversations.length === 0
                ? 'Démarrez un échange depuis une fiche produit en cliquant sur « Discuter avec le vendeur ».'
                : 'Essayez un autre mot-clé ou affichez toutes vos discussions.'}
            </p>
          </div>
        ) : (
          filteredConversations.map((c) => {
            const isCurrent = activeConversation?.id === c.id;
            const hasUnread = c.unreadCount > 0;
            const otherUser = c.buyer?.id === currentUser?.id ? c.seller : c.buyer;
            const timestamp = formatNotificationRelativeTime(c.lastMessageAt || c.createdAt);

            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectConversation(c)}
                className={`w-full p-3.5 text-left transition-colors flex items-start gap-3 cursor-pointer ${
                  isCurrent
                    ? 'bg-purple-50/80 border-l-4 border-purple-700'
                    : hasUnread
                    ? 'bg-purple-50/30 hover:bg-purple-50/50'
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="relative shrink-0">
                  <img
                    src={
                      otherUser?.profilePicture
                        ? formatImageUrl(otherUser.profilePicture)
                        : `https://ui-avatars.com/api/?name=${encodeURIComponent(
                            otherUser?.fullName || 'U'
                          )}&background=7c3aed&color=fff`
                    }
                    alt={otherUser?.fullName}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200"
                  />
                  {hasUnread && (
                    <span
                      className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-purple-700 border-2 border-white"
                      aria-hidden="true"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4
                      className={`text-xs truncate ${
                        hasUnread ? 'font-black text-slate-950' : 'font-bold text-slate-800'
                      }`}
                    >
                      {otherUser?.fullName}
                    </h4>
                    <span className="text-[10px] font-medium text-slate-400 shrink-0">
                      {timestamp}
                    </span>
                  </div>

                  {c.productTitle && (
                    <p className="text-[11px] text-purple-700 font-semibold truncate mt-0.5">
                      {c.productTitle}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p
                      className={`text-xs truncate ${
                        hasUnread ? 'font-semibold text-slate-900' : 'text-slate-500'
                      }`}
                    >
                      {c.lastMessagePreview || 'Nouvel échange'}
                    </p>
                    {hasUnread && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-purple-700 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                        {c.unreadCount > 99 ? '99+' : c.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
