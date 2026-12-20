import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  ShoppingBag,
  Truck,
  Users,
  AlertTriangle,
  RefreshCw,
  LogOut,
  Home,
  ShieldCheck,
  Wrench,
  Lock,
  Eye,
  EyeOff,
  X,
  KeyRound,
  ArrowLeft,
  CheckCircle2,
  BellRing,
  Menu,
} from 'lucide-react';
import { Logo } from '../../Logo';
import {
  AdminDashboard,
  Product,
  Order,
  AdminPayment,
  User,
  FinanceDashboard,
  SellerPayoutItem,
} from '../../../types';
import { financeApi } from '../../../services/api';
import { PaymentsVerificationTab } from '../../finance/FinanceTabPanels';
import { EasyOverviewSection } from './EasyOverviewSection';
import { EasyProductsSection } from './EasyProductsSection';
import { EasyPaymentsSection } from './EasyPaymentsSection';
import { EasyOrdersSection } from './EasyOrdersSection';
import { EasyUsersSection } from './EasyUsersSection';
import { EasyReportsSection } from './EasyReportsSection';
import { EasyOrderDetailModal } from './EasyOrderDetailModal';
import { InfoHoverButton } from './InfoHoverButton';
import { MemberFormData } from './EasyUserFormModal';

export type EasyTabType =
  | 'overview'
  | 'to_collect'
  | 'products'
  | 'payments'
  | 'orders'
  | 'users'
  | 'reports';

const MAINTAINER_ACCESS_CODE = 'NDIITTECH2026';

interface AdminEasyDashboardProps {
  dashboard: AdminDashboard | null;
  products: Product[];
  onSetProductStatus: (productId: number, status: string) => void;
  onDeleteProduct: (productId: number) => void;
  onViewProductDetail: (product: Product) => void;
  orders: Order[];
  onOpenDeliveryModal: (order: Order) => void;
  payments: AdminPayment[];
  reports: any[];
  onOpenReportModal: (report: any) => void;
  users: User[];
  onToggleSuspendUser: (userId: number, currentSuspended: boolean) => void;
  onViewUserDetail: (userId: number) => void;
  onCreateUser: (data: MemberFormData) => Promise<void>;
  onUpdateUser: (userId: number, data: MemberFormData) => Promise<void>;
  onDeleteUser: (user: User) => void;
  currentUser: User | null;
  isAdmin: boolean;
  formatPrice: (amount?: number | null) => string;
  formatDate: (dateStr?: string) => string;
  onUnlockMaintenanceMode: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  onLogout: () => void;
}

export const AdminEasyDashboard: React.FC<AdminEasyDashboardProps> = ({
  dashboard,
  products,
  onSetProductStatus,
  onDeleteProduct,
  onViewProductDetail,
  orders,
  onOpenDeliveryModal,
  payments,
  reports,
  onOpenReportModal,
  users,
  onToggleSuspendUser,
  onViewUserDetail,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  currentUser,
  isAdmin,
  formatPrice,
  formatDate,
  onUnlockMaintenanceMode,
  onRefresh,
  refreshing,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<EasyTabType>('overview');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [selectedOrderDetail, setSelectedOrderDetail] = useState<Order | null>(null);
  const [isMaintenanceModalOpen, setIsMaintenanceModalOpen] = useState(false);
  const [maintenanceCode, setMaintenanceCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  // Données Finance intégrées directement dans Admin (À encaisser + Vendeurs à payer + Comptabilité avancée)
  const [financeDashboard, setFinanceDashboard] = useState<FinanceDashboard | null>(null);
  const [wavePayments, setWavePayments] = useState<AdminPayment[]>([]);
  const [wavePaymentFilter, setWavePaymentFilter] = useState('TO_PROCESS');
  const [wavePaymentQuery, setWavePaymentQuery] = useState('');
  const [sellerPayouts, setSellerPayouts] = useState<SellerPayoutItem[]>([]);
  const [financeFeedback, setFinanceFeedback] = useState<{ msg: string; isError?: boolean } | null>(null);

  const notifyFinance = useCallback((msg: string, isError = false) => {
    setFinanceFeedback({ msg, isError });
    window.setTimeout(() => setFinanceFeedback(null), 5000);
  }, []);

  const loadFinanceData = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [dashRes, payRes, payoutRes] = await Promise.all([
        financeApi.getDashboard(),
        financeApi.getPayments({
          status:
            wavePaymentFilter !== 'ALL' && wavePaymentFilter !== 'TO_PROCESS'
              ? wavePaymentFilter
              : undefined,
          query: wavePaymentQuery || undefined,
          size: 100,
        }),
        financeApi.getPayouts({ size: 80 }),
      ]);
      if (dashRes.data?.data) setFinanceDashboard(dashRes.data.data);
      if (payRes.data?.data) setWavePayments(payRes.data.data.content || []);
      if (payoutRes.data?.data) setSellerPayouts(payoutRes.data.data.content || []);
    } catch {
      // Silencieux si endpoint finance indisponible
    }
  }, [isAdmin, wavePaymentFilter, wavePaymentQuery]);

  useEffect(() => {
    loadFinanceData();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadFinanceData();
      }
    }, 15_000);
    return () => window.clearInterval(intervalId);
  }, [loadFinanceData]);

  const handleRefreshAll = () => {
    onRefresh();
    loadFinanceData();
  };

  const pendingModeration = dashboard?.actionItems?.pendingModerationProducts || 0;
  const pendingReports = dashboard?.actionItems?.pendingReportsAndDisputes || 0;
  const pendingToCollect = financeDashboard
    ? financeDashboard.pendingVerificationCount +
      (financeDashboard.fundsVerifiedCount || 0) +
      financeDashboard.infoRequestedCount
    : 0;
  const pendingSellerPayouts = financeDashboard?.pendingPayoutsCount || 0;

  const tabs: Array<{
    id: EasyTabType;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    badgeColor?: string;
  }> = [
    {
      id: 'overview',
      label: 'Accueil & Chiffres',
      icon: <Home className="w-4 h-4" />,
    },
    ...(isAdmin
      ? [
          {
            id: 'to_collect' as EasyTabType,
            label: 'À encaisser',
            icon: <CheckCircle2 className="w-4 h-4" />,
            badge: pendingToCollect > 0 ? pendingToCollect : undefined,
            badgeColor: 'bg-amber-600 text-white',
          },
        ]
      : []),
    {
      id: 'payments',
      label: 'Argent & Séquestre',
      icon: <ShieldCheck className="w-4 h-4" />,
      badge: pendingSellerPayouts > 0 ? pendingSellerPayouts : undefined,
      badgeColor: 'bg-purple-700 text-white',
    },
    {
      id: 'products',
      label: 'Vêtements',
      icon: <ShoppingBag className="w-4 h-4" />,
      badge: pendingModeration > 0 ? pendingModeration : undefined,
      badgeColor: 'bg-amber-600 text-white',
    },
    {
      id: 'orders',
      label: 'Colis & Livraisons',
      icon: <Truck className="w-4 h-4" />,
      badge: orders.length > 0 ? orders.length : undefined,
      badgeColor: 'bg-gray-100 text-gray-700',
    },
    {
      id: 'users',
      label: 'Membres',
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'reports',
      label: 'Signalements',
      icon: <AlertTriangle className="w-4 h-4" />,
      badge: pendingReports > 0 ? pendingReports : undefined,
      badgeColor: 'bg-rose-600 text-white',
    },
  ];

  const openMaintenancePrompt = () => {
    setMaintenanceCode('');
    setCodeError(null);
    setShowCode(false);
    setIsMaintenanceModalOpen(true);
  };

  const closeMaintenancePrompt = () => {
    setIsMaintenanceModalOpen(false);
    setMaintenanceCode('');
    setCodeError(null);
  };

  const handleMaintenanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (maintenanceCode.trim() !== MAINTAINER_ACCESS_CODE) {
      setCodeError("Code maintenancier incorrect. Accès au tableau de bord technique refusé.");
      return;
    }
    closeMaintenancePrompt();
    onUnlockMaintenanceMode();
  };

  const mobileDrawerAlerts = pendingModeration + pendingReports;
  const isDrawerTabActive =
    activeTab === 'products' ||
    activeTab === 'orders' ||
    activeTab === 'users' ||
    activeTab === 'reports';

  return (
    <div className="min-h-screen bg-[#f8fafc] text-gray-800 pb-24 sm:pb-16">
      {/* 1. BARRE SUPÉRIEURE ÉPURÉE */}
      <header className="bg-white border-b border-gray-150 sticky top-0 z-30 shadow-xs">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link to="/" title="Retour à la page d'accueil" className="shrink-0">
              <Logo size="sm" />
            </Link>
            <div className="hidden sm:flex items-center gap-2">
              <h1 className="text-sm font-black text-gray-900 leading-none">
                ReVibe FliP Administration
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-black">
                Mode Simplifié
              </span>
              <InfoHoverButton
                align="left"
                title="Espace Administration Simplifié"
                text="Interface organisée et directe pour gérer les chiffres, les vêtements, les paiements, les colis, les membres et les litiges."
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="h-9 px-3.5 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-700 text-xs font-black inline-flex items-center gap-1.5 transition-colors shrink-0"
              title="Retourner à la page d'accueil du site"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Page d&apos;accueil</span>
              <Home className="w-3.5 h-3.5 sm:hidden" />
            </Link>

            <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-gray-50 border border-gray-200 text-xs">
              <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-700 font-black flex items-center justify-center text-[10px]">
                {currentUser?.firstName?.charAt(0) || 'A'}
              </span>
              <span className="font-bold text-gray-800 truncate max-w-[140px]">
                {currentUser?.fullName || 'Administrateur'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={refreshing}
              className="p-2 rounded-xl bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-600 transition-colors cursor-pointer"
              title="Actualiser les données"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-purple-600' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="p-2 rounded-xl bg-gray-50 hover:bg-rose-50 border border-gray-200 hover:border-rose-200 text-gray-600 hover:text-rose-600 transition-colors cursor-pointer"
              title="Se déconnecter"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 2. NAVIGATION PAR ONGLETS SIMPLES + ONGLET MAINTENANCIER (Desktop / Tablette) */}
        <div className="hidden sm:block max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 border-t border-gray-100">
          <div className="flex items-center justify-between gap-2 overflow-x-auto py-1.5 no-scrollbar">
            <div className="flex items-center gap-1.5 shrink-0">
              {tabs.map((t) => {
                const isActive = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-purple-700 text-white shadow-sm shadow-purple-600/20'
                        : 'bg-white hover:bg-gray-100 text-gray-600 border border-gray-200'
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                    {t.badge !== undefined && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                          t.badgeColor || 'bg-white text-purple-700'
                        }`}
                      >
                        {t.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {isAdmin && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={openMaintenancePrompt}
                  className="px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shrink-0 cursor-pointer bg-slate-900 hover:bg-slate-800 text-white border border-slate-800 shadow-xs"
                  title="Réservé au maintenancier / développeur (code requis)"
                >
                  <Wrench className="w-3.5 h-3.5 text-amber-400" />
                  <span>Mode Maintenancier</span>
                  <Lock className="w-3 h-3 text-slate-400" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 3. ZONE DE CONTENU PRINCIPALE */}
      <main className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 pt-3.5 space-y-3.5">
        {financeFeedback && (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-bold ${
              financeFeedback.isError
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            {financeFeedback.msg}
          </div>
        )}

        {isAdmin && pendingToCollect > 0 && activeTab !== 'to_collect' && activeTab !== 'overview' && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-amber-950 font-bold">
              <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4 animate-pulse" />
              </span>
              <span>
                <strong>{pendingToCollect} paiement(s) Wave</strong> déclaré(s) en attente de confirmation.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setWavePaymentFilter('TO_PROCESS');
                setActiveTab('to_collect');
              }}
              className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs cursor-pointer transition-colors"
            >
              Ouvrir À encaisser
            </button>
          </div>
        )}

        {activeTab === 'overview' && (
          <EasyOverviewSection
            dashboard={dashboard}
            orders={orders}
            pendingToCollect={pendingToCollect}
            pendingSellerPayouts={pendingSellerPayouts}
            onNavigateTab={(tab) => setActiveTab(tab as EasyTabType)}
            onViewOrderDetail={(order) => setSelectedOrderDetail(order)}
            formatPrice={formatPrice}
            formatDate={formatDate}
          />
        )}

        {activeTab === 'to_collect' && isAdmin && (
          <div className="space-y-3 animate-fadeIn">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-gray-900">
                Paiements Wave à encaisser
              </h2>
              <InfoHoverButton
                align="left"
                title="Validation rapide en 1 clic"
                text="Vérifiez simplement le montant total, le numéro Wave et l'heure sur votre téléphone Wave Business, puis cliquez sur Confirmer."
              />
            </div>
            <PaymentsVerificationTab
              payments={wavePayments}
              statusFilter={wavePaymentFilter}
              setStatusFilter={setWavePaymentFilter}
              search={wavePaymentQuery}
              setSearch={setWavePaymentQuery}
              counts={
                financeDashboard
                  ? {
                      pendingVerification: financeDashboard.pendingVerificationCount,
                      fundsVerified: financeDashboard.fundsVerifiedCount || 0,
                      infoRequested: financeDashboard.infoRequestedCount,
                    }
                  : undefined
              }
              onRefresh={handleRefreshAll}
              onNotify={notifyFinance}
            />
          </div>
        )}

        {activeTab === 'products' && (
          <EasyProductsSection
            products={products}
            onSetProductStatus={onSetProductStatus}
            onDeleteProduct={onDeleteProduct}
            onViewProductDetail={onViewProductDetail}
            formatPrice={formatPrice}
          />
        )}

        {activeTab === 'payments' && (
          <EasyPaymentsSection
            payments={payments}
            dashboard={dashboard}
            financeDashboard={financeDashboard}
            payouts={sellerPayouts}
            isAdmin={isAdmin}
            onRefreshFinance={handleRefreshAll}
            onNotify={notifyFinance}
            formatPrice={formatPrice}
            formatDate={formatDate}
          />
        )}

        {activeTab === 'orders' && (
          <EasyOrdersSection
            orders={orders}
            onOpenDeliveryModal={onOpenDeliveryModal}
            onViewOrderDetail={(order) => setSelectedOrderDetail(order)}
            formatPrice={formatPrice}
            formatDate={formatDate}
          />
        )}

        {activeTab === 'users' && (
          <EasyUsersSection
            users={users}
            onToggleSuspend={onToggleSuspendUser}
            onViewUserDetail={onViewUserDetail}
            onCreateUser={onCreateUser}
            onUpdateUser={onUpdateUser}
            onDeleteUser={onDeleteUser}
            currentUser={currentUser}
          />
        )}

        {activeTab === 'reports' && (
          <EasyReportsSection
            reports={reports}
            onOpenReportModal={onOpenReportModal}
            formatDate={formatDate}
          />
        )}
      </main>

      <EasyOrderDetailModal
        order={selectedOrderDetail}
        onClose={() => setSelectedOrderDetail(null)}
        onOpenDeliveryModal={onOpenDeliveryModal}
        formatPrice={formatPrice}
        formatDate={formatDate}
      />

      {/* 3 bis. BARRE DE NAVIGATION MOBILE FIXE EN BAS (Style app mobile, < sm uniquement) */}
      <nav
        aria-label="Navigation Admin mobile"
        className="fixed bottom-0 inset-x-0 z-40 sm:hidden bg-white border-t border-gray-200 shadow-lg"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="grid grid-cols-4 h-16">
          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen(false);
              setActiveTab('overview');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              activeTab === 'overview' && !isMobileMenuOpen ? 'text-purple-700' : 'text-gray-500'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>Accueil</span>
          </button>

          {isAdmin ? (
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                setActiveTab('to_collect');
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
                activeTab === 'to_collect' && !isMobileMenuOpen ? 'text-purple-700' : 'text-gray-500'
              }`}
            >
              <span className="relative">
                <CheckCircle2 className="w-5 h-5" />
                {pendingToCollect > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-600 text-white text-[9px] font-black flex items-center justify-center">
                    {pendingToCollect}
                  </span>
                )}
              </span>
              <span>À encaisser</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                setActiveTab('orders');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
                activeTab === 'orders' && !isMobileMenuOpen ? 'text-purple-700' : 'text-gray-500'
              }`}
            >
              <Truck className="w-5 h-5" />
              <span>Colis</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen(false);
              setActiveTab('payments');
            }}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              activeTab === 'payments' && !isMobileMenuOpen ? 'text-purple-700' : 'text-gray-500'
            }`}
          >
            <span className="relative">
              <ShieldCheck className="w-5 h-5" />
              {pendingSellerPayouts > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-purple-700 text-white text-[9px] font-black flex items-center justify-center">
                  {pendingSellerPayouts}
                </span>
              )}
            </span>
            <span>Vendeurs</span>
          </button>

          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((v) => !v)}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              isMobileMenuOpen || isDrawerTabActive ? 'text-purple-700' : 'text-gray-500'
            }`}
          >
            <span className="relative">
              <Menu className="w-5 h-5" />
              {mobileDrawerAlerts > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center">
                  {mobileDrawerAlerts}
                </span>
              )}
            </span>
            <span>Menu</span>
          </button>
        </div>
      </nav>

      {/* TIROIR DU BAS MOBILE (Vêtements, Colis, Membres, Signalements, Mode Maintenancier) */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 sm:hidden bg-slate-950/50 backdrop-blur-2xs flex items-end animate-fadeIn"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-3xl p-5 pb-7 space-y-3 shadow-2xl border-t border-gray-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <h3 className="text-sm font-black text-gray-900">Menu Administration</h3>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Fermer le menu"
                className="p-2 rounded-full bg-gray-100 text-gray-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {[
                {
                  id: 'products' as EasyTabType,
                  label: 'Vêtements',
                  icon: <ShoppingBag className="w-4 h-4" />,
                  badge: pendingModeration,
                  badgeBg: 'bg-amber-600 text-white',
                },
                {
                  id: 'orders' as EasyTabType,
                  label: 'Colis & Livraisons',
                  icon: <Truck className="w-4 h-4" />,
                  badge: orders.length,
                  badgeBg: 'bg-gray-100 text-gray-700',
                },
                {
                  id: 'users' as EasyTabType,
                  label: 'Membres',
                  icon: <Users className="w-4 h-4" />,
                  badge: 0,
                  badgeBg: '',
                },
                {
                  id: 'reports' as EasyTabType,
                  label: 'Signalements',
                  icon: <AlertTriangle className="w-4 h-4" />,
                  badge: pendingReports,
                  badgeBg: 'bg-rose-600 text-white',
                },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`flex items-center justify-between gap-2 px-3.5 py-3.5 rounded-2xl border font-black cursor-pointer transition-all ${
                    activeTab === item.id
                      ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                      : 'bg-gray-50 text-gray-800 border-gray-200 hover:bg-purple-50'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-black shrink-0 ${
                        activeTab === item.id ? 'bg-white text-purple-700' : item.badgeBg
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  openMaintenancePrompt();
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
              >
                <Wrench className="w-4 h-4 text-amber-400" />
                <span>Mode Maintenancier</span>
                <Lock className="w-3.5 h-3.5 text-slate-400" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4. MODALE CODE MAINTENANCIER */}
      {isMaintenanceModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn"
          onClick={closeMaintenancePrompt}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 border border-gray-150 shadow-2xl space-y-5 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={closeMaintenancePrompt}
              aria-label="Fermer"
              className="absolute top-5 right-5 p-2 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3.5 pr-8">
              <div className="w-12 h-12 rounded-2xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0 shadow-md">
                <KeyRound className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-gray-900">
                  Accès Mode Maintenancier
                </h3>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                  Cet espace active le tableau de bord développeur complet (paramètres techniques, journal d'audit, CMS, catégories, graphiques avancés).
                </p>
              </div>
            </div>

            <form onSubmit={handleMaintenanceSubmit} className="space-y-4">
              {codeError && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  {codeError}
                </div>
              )}

              <div>
                <label
                  htmlFor="maintainer-access-code"
                  className="block text-xs font-bold text-gray-700 mb-1.5"
                >
                  Code d'accès maintenancier
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="maintainer-access-code"
                    type={showCode ? 'text' : 'password'}
                    autoFocus
                    required
                    value={maintenanceCode}
                    onChange={(e) => {
                      setMaintenanceCode(e.target.value);
                      if (codeError) setCodeError(null);
                    }}
                    placeholder="Saisissez le code maintenancier..."
                    className="w-full h-11 pl-10 pr-11 rounded-2xl bg-gray-50 border border-gray-200 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:bg-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCode((v) => !v)}
                    aria-label={showCode ? 'Masquer le code' : 'Afficher le code'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-700 cursor-pointer"
                  >
                    {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeMaintenancePrompt}
                  className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black transition-all shadow-md cursor-pointer flex items-center gap-2"
                >
                  <Wrench className="w-3.5 h-3.5 text-amber-400" />
                  <span>Activer le dashboard technique</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
