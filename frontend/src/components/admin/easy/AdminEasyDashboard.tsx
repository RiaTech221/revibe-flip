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
  SlidersHorizontal,
  BellRing,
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
import { AdminAdvancedAccountingSection } from './AdminAdvancedAccountingSection';
import { InfoHoverButton } from './InfoHoverButton';
import { MemberFormData } from './EasyUserFormModal';

export type EasyTabType =
  | 'overview'
  | 'to_collect'
  | 'products'
  | 'payments'
  | 'orders'
  | 'users'
  | 'reports'
  | 'accounting';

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
  const advancedAccountingAlerts =
    (financeDashboard?.openDisputesCount || 0) +
    (financeDashboard?.pendingRefundsCount || 0) +
    (financeDashboard?.openReconciliationAnomaliesCount || 0);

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
            badgeColor: 'bg-amber-500 text-white',
          },
        ]
      : []),
    {
      id: 'payments',
      label: 'Argent & Séquestre',
      icon: <ShieldCheck className="w-4 h-4" />,
      badge: pendingSellerPayouts > 0 ? pendingSellerPayouts : undefined,
      badgeColor: 'bg-emerald-600 text-white',
    },
    {
      id: 'products',
      label: 'Vêtements',
      icon: <ShoppingBag className="w-4 h-4" />,
      badge: pendingModeration > 0 ? pendingModeration : undefined,
      badgeColor: 'bg-amber-500 text-white',
    },
    {
      id: 'orders',
      label: 'Colis & Livraisons',
      icon: <Truck className="w-4 h-4" />,
      badge: orders.length > 0 ? orders.length : undefined,
      badgeColor: 'bg-purple-100 text-purple-700',
    },
    {
      id: 'users',
      label: 'Membres',
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'reports',
      label: 'Litiges & Réclamations',
      icon: <AlertTriangle className="w-4 h-4" />,
      badge: pendingReports > 0 ? pendingReports : undefined,
      badgeColor: 'bg-rose-500 text-white',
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

  return (
    <div className="min-h-screen bg-[#f8fafc] text-gray-800 pb-16">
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
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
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

        {/* 2. NAVIGATION PAR ONGLETS SIMPLES + ONGLET MAINTENANCIER */}
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 border-t border-gray-100">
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
                  onClick={() => setActiveTab('accounting')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shrink-0 cursor-pointer border shadow-xs ${
                    activeTab === 'accounting'
                      ? 'bg-cyan-800 text-white border-cyan-800'
                      : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-900 border-cyan-200'
                  }`}
                  title="Ouvrir la comptabilité avancée (commissions, remboursements, journal, rapprochement)"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Comptabilité avancée</span>
                  {advancedAccountingAlerts > 0 && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full font-black bg-rose-600 text-white">
                      {advancedAccountingAlerts}
                    </span>
                  )}
                </button>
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

        {isAdmin && pendingToCollect > 0 && activeTab !== 'to_collect' && (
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
            onRefreshFinance={handleRefreshAll}
            onNotify={notifyFinance}
            formatPrice={formatPrice}
            formatDate={formatDate}
          />
        )}

        {activeTab === 'accounting' && isAdmin && (
          <AdminAdvancedAccountingSection
            isAdmin={isAdmin}
            financeDashboard={financeDashboard}
            onRefreshSummary={handleRefreshAll}
            onNotify={notifyFinance}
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
