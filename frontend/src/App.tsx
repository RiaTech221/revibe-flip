/**
 * Composant Racine de l'Application ReVibe FliP
 * 
 * Point d'orchestration principal de l'application frontend :
 *  * - Configuration des fournisseurs de contexte (AuthProvider, CartProvider)
 *  * - Définition de l'ensemble des routes React Router (publiques, authentifiées, vendeur, admin)
 *  * - Affichage persistant de la Navbar, du tiroir panier et du Footer
 */

import React, { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate, Link } from 'react-router-dom';
import { AlertTriangle, LogOut } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { PlatformStatusProvider, usePlatformStatus } from './context/PlatformStatusContext';
import { ToastProvider } from './context/ToastContext';
import { shouldShowMaintenance } from './utils/platformStatus';
import { MaintenancePage } from './pages/MaintenancePage';
import { Navbar } from './components/Navbar';
import { MobileTabBar } from './components/MobileTabBar';
import { Footer } from './components/Footer';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ScrollToTop } from './components/ScrollToTop';
import { AnnouncementBanner } from './components/AnnouncementBanner';

import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';

// Pages secondaires chargées à la demande (code splitting par route, US-44)
const SellPage = lazy(() => import('./pages/SellPage').then((m) => ({ default: m.SellPage })));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage })));
const OrderDetailPage = lazy(() => import('./pages/OrderDetailPage').then((m) => ({ default: m.OrderDetailPage })));
const PaymentReturnPage = lazy(() => import('./pages/PaymentReturnPage').then((m) => ({ default: m.PaymentReturnPage })));
const MessagesPage = lazy(() => import('./pages/MessagesPage').then((m) => ({ default: m.MessagesPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const SellerDashboardPage = lazy(() => import('./pages/SellerDashboardPage').then((m) => ({ default: m.SellerDashboardPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const FinancePage = lazy(() => import('./pages/FinancePage').then((m) => ({ default: m.FinancePage })));
const CommentCaMarchePage = lazy(() => import('./pages/CommentCaMarchePage').then((m) => ({ default: m.CommentCaMarchePage })));
const FaqPage = lazy(() => import('./pages/FaqPage').then((m) => ({ default: m.FaqPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })));
const CmsPageView = lazy(() => import('./pages/CmsPageView').then((m) => ({ default: m.CmsPageView })));

const RouteFallback: React.FC = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <div className="w-10 h-10 rounded-full border-4 border-purple-200 border-t-purple-700 animate-spin" />
  </div>
);

const AppLayout: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();
  const { status, loading: statusLoading, refreshStatus } = usePlatformStatus();

  // Synchronisation SEO par route : URL canonique propre + noindex sur les pages privées
  useEffect(() => {
    const cleanPath = location.pathname === '/' ? '/' : location.pathname.replace(/\/+$/, '');
    const canonicalHref = `https://revibeflip.tech${cleanPath}`;
    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalHref);

    const isPrivatePath =
      cleanPath.startsWith('/admin') ||
      cleanPath.startsWith('/finance') ||
      cleanPath.startsWith('/checkout') ||
      cleanPath.startsWith('/orders') ||
      cleanPath.startsWith('/payment') ||
      cleanPath.startsWith('/messages') ||
      cleanPath.startsWith('/profile') ||
      cleanPath.startsWith('/seller') ||
      cleanPath.startsWith('/sell') ||
      cleanPath === '/login' ||
      cleanPath === '/register' ||
      cleanPath === '/forgot-password';

    let robotsMeta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.setAttribute('name', 'robots');
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.setAttribute('content', isPrivatePath ? 'noindex, nofollow' : 'index, follow');
  }, [location.pathname]);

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

  const isAdminRoute = location.pathname.startsWith('/admin') || location.pathname.startsWith('/finance');
  const isSellerRoute = location.pathname.startsWith('/seller');
  const isMessagesRoute = location.pathname.startsWith('/messages');
  const isAuthPage =
    location.pathname === '/login' ||
    location.pathname === '/register' ||
    location.pathname === '/forgot-password';
  const isStorefront = !isAdminRoute && !isSellerRoute && !isAuthPage;
  // Écrans « push » du natif (détail produit, checkout, commandes, paiement) :
  // pas de tab bar — la fiche produit a sa propre barre d'actions fixes.
  const isStackRoute =
    location.pathname.startsWith('/product/') ||
    location.pathname.startsWith('/checkout') ||
    location.pathname.startsWith('/orders') ||
    location.pathname.startsWith('/payment');

  const disabledFeatureLabels: string[] = [];
  if (!status.registrationEnabled) disabledFeatureLabels.push('Inscription');
  if (!status.paymentEnabled) disabledFeatureLabels.push('Paiement');
  if (!status.listingPublicationEnabled) disabledFeatureLabels.push("Publication d'annonce");
  if (!status.messagingEnabled) disabledFeatureLabels.push('Messagerie');

  return (
    <div className="flex flex-col min-h-screen">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-purple-700 focus:text-white focus:text-xs focus:font-bold focus:shadow-lg"
      >
        Passer au contenu principal
      </a>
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
      <main id="main-content" className="flex-1">
        <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Authentification Split Screen Moderne */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<LoginPage initialMode="forgot-password" />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* 1. VITRINE CLIENT & SHOPPING */}
          <Route path="/" element={<HomePage />} />
          <Route path="/catalog" element={<CatalogPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/product/:id" element={<ProductDetailPage />} />

          {/* Achats & Suivi Client */}
          <Route
            path="/checkout/cart"
            element={
              <ProtectedRoute>
                <CheckoutPage mode="cart" />
              </ProtectedRoute>
            }
          />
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

          {/* 3. CONSOLE ADMINISTRATEUR & ESPACE GESTIONNAIRE FINANCIER */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute adminOnly>
                <AdminPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/finance"
            element={
              <ProtectedRoute financeOnly>
                <FinancePage />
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
        </Suspense>
      </main>
      {isStorefront && !isStackRoute && (
        <div
          aria-hidden="true"
          className="sm:hidden"
          style={{ height: 'calc(3.875rem + env(safe-area-inset-bottom, 0px))' }}
        />
      )}
      {isStorefront && !isMessagesRoute && <Footer />}
      {isStorefront && !isStackRoute && <MobileTabBar />}
      <AuthModal />
      <CartDrawer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ToastProvider>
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
    </ToastProvider>
  );
};

export default App;
