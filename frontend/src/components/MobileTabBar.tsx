/**
 * Barre d'onglets inférieure mobile ReVibe FliP
 *
 * Reproduit fidèlement la navigation par onglets de l'application native
 * (`mobile/src/navigation/TabNavigator.tsx`) pour donner au site web
 * consulté sur téléphone une ergonomie et un rendu « app » :
 *  * - Accueil : vitrine et découvertes
 *  * - Catalogue : recherche et filtrage
 *  * - Vendeur : publier une annonce (icône + label roses, comme le natif)
 *  * - Messages : discussions avec badge de non-lus
 *  * - Profil : compte, commandes et ventes
 *
 * Visible uniquement sous le breakpoint `sm` (mobile) ; sur desktop
 * la navigation classique de la Navbar reste utilisée.
 */

import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Home, Search, PlusCircle, MessageCircle, User } from 'lucide-react';
import { chatApi } from '../services/api';

type TabKey = 'home' | 'catalog' | 'sell' | 'messages' | 'profile';

const resolveActiveTab = (pathname: string): TabKey | null => {
  if (pathname === '/') return 'home';
  if (pathname.startsWith('/catalog') || pathname.startsWith('/product')) return 'catalog';
  if (pathname.startsWith('/sell') || pathname.startsWith('/seller')) return 'sell';
  if (pathname.startsWith('/messages')) return 'messages';
  if (pathname.startsWith('/profile') || pathname.startsWith('/orders')) return 'profile';
  return null;
};

interface TabDefinition {
  key: TabKey;
  to: string;
  label: string;
  icon: React.ComponentType<{ size?: number | string; color?: string; className?: string }>;
  isSell?: boolean;
}

const TABS: TabDefinition[] = [
  { key: 'home', to: '/', label: 'Accueil', icon: Home },
  { key: 'catalog', to: '/catalog', label: 'Catalogue', icon: Search },
  { key: 'sell', to: '/sell', label: 'Vendeur', icon: PlusCircle, isSell: true },
  { key: 'messages', to: '/messages', label: 'Messages', icon: MessageCircle },
  { key: 'profile', to: '/profile', label: 'Profil', icon: User },
];

const ACTIVE_COLOR = '#7e22ce'; // colors.primary
const INACTIVE_COLOR = '#64748b'; // colors.textMuted
const SELL_COLOR = '#db2777'; // colors.secondary

export const MobileTabBar: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const activeTab = resolveActiveTab(location.pathname);
  const [unreadMessages, setUnreadMessages] = useState(0);

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadMessages(0);
      return;
    }
    let cancelled = false;
    const refresh = () => {
      chatApi
        .getUnreadCount()
        .then((res) => {
          if (!cancelled && res.data) setUnreadMessages(res.data.data ?? 0);
        })
        .catch(() => {});
    };
    refresh();
    window.addEventListener('revibe:messages-read', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('revibe:messages-read', refresh);
    };
  }, [isAuthenticated, location.pathname]);

  return (
    <nav
      aria-label="Navigation principale mobile"
      className="fixed bottom-0 inset-x-0 z-40 sm:hidden bg-white border-t border-slate-100"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="flex items-stretch" style={{ height: 62 }}>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const Icon = tab.icon;
          const iconColor = tab.isSell
            ? SELL_COLOR
            : isActive
              ? ACTIVE_COLOR
              : INACTIVE_COLOR;
          const labelColor = tab.isSell ? SELL_COLOR : isActive ? ACTIVE_COLOR : INACTIVE_COLOR;

          return (
            <Link
              key={tab.key}
              to={tab.to}
              className="flex-1 flex flex-col items-center justify-center gap-1"
            >
              <span className="relative">
                <Icon size={tab.isSell ? 26 : 24} color={iconColor} />
                {tab.key === 'messages' && unreadMessages > 0 && (
                  <span
                    className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 bg-purple-600 text-white text-[9px] font-bold rounded-full flex items-center justify-center"
                    style={{ overflow: 'visible' }}
                  >
                    {unreadMessages > 99 ? '99+' : unreadMessages}
                  </span>
                )}
              </span>
              <span
                className="text-[11px] leading-none"
                style={{ color: labelColor, fontWeight: 700 }}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
