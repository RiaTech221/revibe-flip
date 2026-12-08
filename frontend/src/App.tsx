/**
 * Composant Racine de l'Application ReVibe FliP
 * 
 * Point d'orchestration principal de l'application frontend :
 *  * - Configuration des fournisseurs de contexte (AuthProvider, CartProvider)
 *  * - Définition de l'ensemble des routes React Router (publiques, authentifiées, vendeur, admin)
 *  * - Affichage persistant de la Navbar, du tiroir panier et du Footer
 */

import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate, Link } from 'react-router-dom';
import { AlertTriangle, LogOut } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { PlatformStatusProvider, usePlatformStatus } from './context/PlatformStatusContext';
import { shouldShowMaintenance } from './utils/platformStatus';
import { MaintenancePage } from './pages/MaintenancePage';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ScrollToTop } from './components/ScrollToTop';
import { AnnouncementBanner } from './components/AnnouncementBanner';

import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { SellPage } from './pages/SellPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { PaymentReturnPage } from './pages/PaymentReturnPage';
import { MessagesPage } from './pages/MessagesPage';
import { ProfilePage } from './pages/ProfilePage';
import { SellerDashboardPage } from './pages/SellerDashboardPage';
import { AdminPage } from './pages/AdminPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { CommentCaMarchePage } from './pages/CommentCaMarchePage';
import { FaqPage } from './pages/FaqPage';
import { ContactPage } from './pages/ContactPage';
import { CmsPageView } from './pages/CmsPageView';

const AppLayout: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();
  const { status, loading: statusLoading, refreshStatus } = usePlatformStatus();

  const handleMaintenanceLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  if (shouldShowMaintenance(status, user, location.pathname)) {
    return (
      <MaintenancePage
        message={status.maintenanceMessage}
        loading={statusLoading}
        onCheckAvailability={refreshStatus}
        isAuthenticated={isAuthenticated}
        userName={user?.fullName || user?.phone}
        onLogout={handleMaintenanceLogout}
      />
    );
  }

  const isAdminRoute = location.pathname.startsWith('/admin');
  const isSellerRoute = location.pathname.startsWith('/seller');
  const isAuthPage = location.pathname === '/login' || location.pathname === '/register';
  const isStorefront = !isAdminRoute && !isSellerRoute && !isAuthPage;

  const disabledFeatureLabels: string[] = [];
  if (!status.registrationEnabled) disabledFeatureLabels.push('Inscription');
  if (!status.paymentEnabled) disabledFeatureLabels.push('Paiement');
  if (!status.listingPublicationEnabled) disabledFeatureLabels.push("Publication d'annonce");
  if (!status.messagingEnabled) disabledFeatureLabels.push('Messagerie');

  return (
    <div className="flex flex-col min-h-screen">
      {isStorefront && (
        <>
          {status.maintenanceMode && user?.role === 'ROLE_ADMIN' && (
            <div
              role="alert"
              className="sticky top-0 z-50 w-full bg-amber-500 text-slate-950 px-4 py-2 text-xs sm:text-sm font-black shadow-sm flex flex-wrap items-center justify-center gap-3"
            >
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Mode maintenance actif : seuls les administrateurs ont accès</span>
              </span>
              <Link
                to="/admin"
                className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
              >
                Console Admin
              </Link>
              <button
                type="button"
                onClick={handleMaintenanceLogout}
                className="px-2.5 py-1 rounded-lg bg-white/90 hover:bg-white text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Se déconnecter</span>
              </button>
            </div>
          )}
          <AnnouncementBanner />
          {disabledFeatureLabels.length > 0 && (
            <div
              role="status"
              className="w-full bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 text-center text-xs font-semibold"
            >
              Temporairement indisponible : {disabledFeatureLabels.join(', ')}.
            </div>
          )}
          <Navbar />
        </>
      )}
      <main className="flex-1">
        <Routes>
          {/* Authentification Split Screen Moderne */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<LoginPage initialMode="forgot-password" />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* 1. VITRINE CLIENT & SHOPPING */}
          <Route path="/" element={<HomePage />} />
          <Route path="/catalog" element={<CatalogPage />} />
          <Route path="/product/:id" element={<ProductDetailPage />} />

          {/* Achats & Suivi Client */}
          <Route
            path="/checkout/:productId"
            element={
              <ProtectedRoute>
                <CheckoutPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders/:id"
            element={
              <ProtectedRoute>
                <OrderDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders/payment-return"
            element={
              <ProtectedRoute>
                <PaymentReturnPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payment/success"
            element={
              <ProtectedRoute>
                <PaymentReturnPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payment/cancel"
            element={
              <ProtectedRoute>
                <PaymentReturnPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />

          {/* 2. ESPACE VENDEUR DÉDIÉ (SELLER HUB) */}
          <Route
            path="/seller"
            element={
              <ProtectedRoute>
                <SellerDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sell"
            element={
              <ProtectedRoute>
                <SellPage />
              </ProtectedRoute>
            }
          />

          {/* 3. CONSOLE ADMINISTRATEUR SAAS */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute adminOnly>
                <AdminPage />
              </ProtectedRoute>
            }
          />

          {/* 4. PAGES PUBLIQUES : AIDE, CONTACT & LÉGAL */}
          <Route path="/comment-ca-marche" element={<CommentCaMarchePage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/cgu" element={<CmsPageView fixedSlug="cgu" />} />
          <Route path="/confidentialite" element={<CmsPageView fixedSlug="confidentialite" />} />
          <Route path="/mentions-legales" element={<CmsPageView fixedSlug="mentions-legales" />} />
          <Route path="/p/:slug" element={<CmsPageView />} />

          {/* Redirection 404 vers l'accueil vitrine */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {isStorefront && <Footer />}
      <AuthModal />
      <CartDrawer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <PlatformStatusProvider>
        <CartProvider>
          <Router>
            <ScrollToTop />
            <AppLayout />
          </Router>
        </CartProvider>
      </PlatformStatusProvider>
    </AuthProvider>
  );
};

export default App;
