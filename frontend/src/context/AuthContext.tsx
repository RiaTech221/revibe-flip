/**
 * Contexte d'Authentification Global ReVibe FliP
 * 
 * Fournit l'état d'authentification à l'ensemble de l'arborescence React :
 *  * - Utilisateur actuellement connecté (User) et son statut (rôles, vérification, pays)
 *  * - Fonctions de login, logout, rechargement du profil et modal de connexion
 *  * - Persistance du token JWT dans le stockage local (localStorage)
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, AdminPermission } from '../types';
import { authApi } from '../services/api';
import { setAccessToken } from '../services/httpClient';
import { clearPurchaseStorage } from '../utils/purchaseStorage';
import { lockAdminFinanceAccess } from '../utils/financeAccess';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  isFinancialManager: boolean;
  canAccessFinance: boolean;
  hasPermission: (permission: AdminPermission) => boolean;
  loading: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
  updateUser: (updatedUser: User) => void;
  isAuthModalOpen: boolean;
  authModalMode: 'login' | 'register' | 'otp';
  pendingPhone: string;
  openAuthModal: (mode?: 'login' | 'register' | 'otp', phone?: string) => void;
  closeAuthModal: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

let activeRefreshPromise: Promise<{ token: string; user: User } | null> | null = null;

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'otp'>('login');
  const [pendingPhone, setPendingPhone] = useState('');

  const updateUser = (updatedUser: User) => {
    setUser(updatedUser);
  };

  const refreshUser = async () => {
    try {
      if (token) {
        const meRes = await authApi.getMe();
        if (meRes.data && meRes.data.data) {
          setUser(meRes.data.data);
          return;
        }
      }
      if (!activeRefreshPromise) {
        activeRefreshPromise = authApi
          .refresh()
          .then((refreshRes) => {
            const newToken = refreshRes.data?.data?.token;
            const refreshedUser = refreshRes.data?.data?.user;
            return newToken && refreshedUser ? { token: newToken, user: refreshedUser } : null;
          })
          .finally(() => {
            activeRefreshPromise = null;
          });
      }
      const result = await activeRefreshPromise;
      if (result) {
        setAccessToken(result.token);
        setToken(result.token);
        setUser(result.user);
        return;
      }
      const res = await authApi.getMe();
      if (res.data && res.data.data) {
        setUser(res.data.data);
      }
    } catch {
      setAccessToken(null);
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = (newToken: string, newUser: User) => {
    sessionStorage.removeItem('revibe_logged_out');
    sessionStorage.removeItem('revibe_admin_dev_unlocked');
    setAccessToken(newToken);
    setToken(newToken);
    setUser(newUser);
    closeAuthModal();
  };

  const logout = async () => {
    sessionStorage.setItem('revibe_logged_out', '1');
    sessionStorage.removeItem('revibe_admin_dev_unlocked');
    lockAdminFinanceAccess();
    clearPurchaseStorage();
    window.dispatchEvent(new CustomEvent('revibe:explicit-logout'));
    setAccessToken(null);
    setToken(null);
    setUser(null);
    try {
      await authApi.logout();
    } catch {
      // Ignore network errors during logout
    }
    window.location.replace('/login');
  };

  const openAuthModal = (mode: 'login' | 'register' | 'otp' = 'login', phone = '') => {
    setAuthModalMode(mode);
    setPendingPhone(phone);
    setIsAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setIsAuthModalOpen(false);
  };

  const isAuthenticated = !!token && !!user;
  const isAdmin = user?.role === 'ROLE_ADMIN';
  const isCollaborator = user?.role === 'ROLE_COLLABORATOR';
  const isFinancialManager = user?.role === 'ROLE_FINANCIAL_MANAGER';
  const isStaff = isAdmin || isCollaborator;
  const canAccessFinance = isAdmin || isFinancialManager;

  const hasPermission = (permission: AdminPermission): boolean => {
    if (isAdmin) return true;
    if (!isCollaborator || !user?.adminPermissions) return false;
    return user.adminPermissions.includes(permission);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        isAdmin,
        isStaff,
        isFinancialManager,
        canAccessFinance,
        hasPermission,
        loading,
        login,
        logout,
        refreshUser,
        updateUser,
        isAuthModalOpen,
        authModalMode,
        pendingPhone,
        openAuthModal,
        closeAuthModal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
