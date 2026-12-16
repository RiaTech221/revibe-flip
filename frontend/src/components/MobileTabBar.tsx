/**
 * Barre d'onglets inférieure mobile ReVibe FliP
 *
 * Reproduit la navigation par onglets de l'application native
 * (`mobile/src/navigation/TabNavigator.tsx`) pour donner au site web
 * consulté sur téléphone une ergonomie et un rendu « app » :
 *  * - Accueil : vitrine et découvertes
 *  * - Catalogue : recherche et filtrage
 *  * - Vendeur : bouton central surélevé (publier une annonce)
 *  * - Messages : discussions avec badge de non-lus
 *  * - Profil : compte, commandes et ventes
 *
 * Visible uniquement sous le breakpoint `sm` (mobile) ; sur desktop
 * la navigation classique de la Navbar reste utilisée.
 */

import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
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

export const MobileTabBar: React.FC = () => {
  const location = useLocation();
  const activeTab = resolveActiveTab(location.pathname);
  const [unreadMessages, setUnreadMessages] = useState(0);

  useEffect(() => {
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
  }, [location.pathname]);

  return (
    <nav
      aria-label="Navigation principale mobile"
      className="fixed bottom-0 inset-x-0 z-40 sm:hidden bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom,0px)]"
    >
      <div className="flex items-stretch h-16">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const Icon = tab.icon;

          if (tab.isSell) {
            return (
              <Link
                key={tab.key}
                to={tab.to}
                className="flex-1 flex flex-col items-center justify-end pb-1.5 relative"
                aria-label="Vendre un article"
              >
                <span
                  className={`absolute -top-5 w-12 h-12 rounded-full flex items-center justify-center shadow-lg ring-4 ring-white transition-transform active:scale-95 ${
                    isActive ? 'bg-purple-800' : 'bg-pink-600'
                  }`}
                >
                  <Icon size={22} color="#ffffff" />
                </span>
                <span
                  className={`text-[10px] font-black mt-1 ${
                    isActive ? 'text-purple-800' : 'text-pink-600'
                  }`}
                >
                  {tab.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={tab.key}
              to={tab.to}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive ? 'text-purple-700' : 'text-slate-400'
              }`}
            >
              <span className="relative">
                <Icon size={22} color={isActive ? '#7e22ce' : '#94a3b8'} />
                {tab.key === 'messages' && unreadMessages > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 bg-purple-600 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                    {unreadMessages > 99 ? '99+' : unreadMessages}
                  </span>
                )}
              </span>
              <span className={`text-[10px] ${isActive ? 'font-bold' : 'font-medium'}`}>
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
