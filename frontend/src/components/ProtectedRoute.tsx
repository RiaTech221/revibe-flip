/**
 * Composant de Protection des Routes ReVibe FliP
 * 
 * Garde de navigation React Router assurant la sécurité des accès :
 *  * - Redirige les utilisateurs non connectés vers la page de login
 *  * - Vérifie les rôles requis (ex: ROLE_ADMIN pour les pages du back-office)
 */

import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactElement;
  adminOnly?: boolean;
  financeOnly?: boolean;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  adminOnly = false,
  financeOnly = false,
}) => {
  const { isAuthenticated, isStaff, canAccessFinance, loading, refreshUser } = useAuth();
  const location = useLocation();

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        if (sessionStorage.getItem('revibe_logged_out') === '1') {
          window.location.replace('/login');
          return;
        }
        refreshUser();
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [refreshUser]);

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated || sessionStorage.getItem('revibe_logged_out') === '1') {
    const redirectUrl = location.pathname + location.search;
    return <Navigate to={`/login?redirect=${encodeURIComponent(redirectUrl)}`} state={{ from: location }} replace />;
  }

  if (adminOnly && !isStaff) {
    return <Navigate to="/" replace />;
  }

  if (financeOnly && !canAccessFinance) {
    return <Navigate to="/" replace />;
  }

  return children;
};
