import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  CheckCircle2,
  Layers,
  Percent,
  ArrowUpRight,
  AlertTriangle,
  RotateCcw,
  BookOpen,
  FileSearch,
  RefreshCw,
  LogOut,
  Wallet,
  ShieldCheck,
  ArrowLeft,
  BellRing,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { financeApi } from '../services/api';
import {
  AdminPayment,
  CommissionSummary,
  DisputeItem,
  FinanceDashboard,
  FinancialOperationItem,
  OrderFundTracking,
  ReconciliationAnomalyItem,
  ReconciliationBatchItem,
  RefundItem,
  SellerPayoutItem,
} from '../types';
import {
  CommissionsTab,
  DisputesTab,
  formatDateTimeFr,
  formatFcfa,
  FundsTrackingTab,
  JournalTab,
  PaymentsVerificationTab,
  PayoutsTab,
  ReconciliationTab,
  RefundsTab,
} from '../components/finance/FinanceTabPanels';
import { Modal } from '../components/common/Modal';

type FinanceTab =
  | 'dashboard'
  | 'payments'
  | 'funds'
  | 'commissions'
  | 'payouts'
  | 'disputes'
  | 'refunds'
  | 'journal'
  | 'reconciliation';

const VALID_FINANCE_TABS: FinanceTab[] = [
  'dashboard',
  'payments',
  'funds',
  'commissions',
  'payouts',
  'disputes',
  'refunds',
  'journal',
  'reconciliation',
];

const ADVANCED_FINANCE_TABS: FinanceTab[] = [
  'funds',
  'commissions',
  'disputes',
  'refunds',
  'journal',
  'reconciliation',
];

export const FinancePage: React.FC = () => {
  const { user, isAdmin, logout } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTabParam = searchParams.get('tab') as FinanceTab | null;
  const activeTab: FinanceTab =
    rawTabParam && VALID_FINANCE_TABS.includes(rawTabParam) ? rawTabParam : 'payments';
  const [showAdvancedTabs, setShowAdvancedTabs] = useState<boolean>(() =>
    Boolean(rawTabParam && ADVANCED_FINANCE_TABS.includes(rawTabParam))
  );
  const setActiveTab = (tab: FinanceTab) => {
    if (ADVANCED_FINANCE_TABS.includes(tab)) {
      setShowAdvancedTabs(true);
    }
    setSearchParams(tab === 'payments' ? {} : { tab });
  };
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ msg: string; isError?: boolean } | null>(null);

  const [dashboard, setDashboard] = useState<FinanceDashboard | null>(null);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [paymentStatus, setPaymentStatus] = useState('TO_PROCESS');
  const [paymentQuery, setPaymentQuery] = useState('');

  const [fundsTracking, setFundsTracking] = useState<OrderFundTracking[]>([]);
  const [fundStage, setFundStage] = useState('ALL');

  const [commissionSummary, setCommissionSummary] = useState<CommissionSummary | null>(null);
  const [payouts, setPayouts] = useState<SellerPayoutItem[]>([]);
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [refunds, setRefunds] = useState<RefundItem[]>([]);
  const [journal, setJournal] = useState<FinancialOperationItem[]>([]);
  const [journalQuery, setJournalQuery] = useState('');

  const [batches, setBatches] = useState<ReconciliationBatchItem[]>([]);
  const [anomalies, setAnomalies] = useState<ReconciliationAnomalyItem[]>([]);

  const [isWaveBalanceModalOpen, setIsWaveBalanceModalOpen] = useState(false);
  const [waveBalanceInput, setWaveBalanceInput] = useState('');
  const [waveBalanceNotes, setWaveBalanceNotes] = useState('');
  const previousPendingCountRef = useRef<number | null>(null);

  const playNewPaymentChime = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {
      // Ignorer si l'audio est bloqué par le navigateur
    }
  }, []);

  const notify = (msg: string, isError = false) => {
    setFeedback({ msg, isError });
    setTimeout(() => setFeedback(null), 5000);
  };

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [
        dashRes,
        payRes,
        fundsRes,
        commRes,
        payoutRes,
        dispRes,
        refRes,
        jRes,
        batchRes,
        anomRes,
      ] = await Promise.all([
        financeApi.getDashboard(),
        financeApi.getPayments({
          status:
            paymentStatus !== 'ALL' && paymentStatus !== 'TO_PROCESS'
              ? paymentStatus
              : undefined,
          query: paymentQuery || undefined,
          size: 100,
        }),
        financeApi.getFundsTracking(fundStage),
        financeApi.getCommissions(),
        financeApi.getPayouts({ size: 50 }),
        financeApi.getDisputes({ size: 50 }),
        financeApi.getRefunds({ size: 50 }),
        financeApi.getJournal({ query: journalQuery || undefined, size: 80 }),
        financeApi.getReconciliationBatches(),
        financeApi.getReconciliationAnomalies(),
      ]);

      if (dashRes.data?.data) {
        const nextDash = dashRes.data.data;
        const nextPendingTotal = (nextDash.pendingVerificationCount || 0) + (nextDash.fundsVerifiedCount || 0);
        if (
          previousPendingCountRef.current !== null &&
          nextPendingTotal > previousPendingCountRef.current
        ) {
          playNewPaymentChime();
          notify('Nouveau paiement Wave reçu — vérification requise.');
        }
        previousPendingCountRef.current = nextPendingTotal;
        setDashboard(nextDash);
      }
      if (payRes.data?.data) setPayments(payRes.data.data.content || []);
      if (fundsRes.data?.data) setFundsTracking(fundsRes.data.data || []);
      if (commRes.data?.data) setCommissionSummary(commRes.data.data);
      if (payoutRes.data?.data) setPayouts(payoutRes.data.data.content || []);
      if (dispRes.data?.data) setDisputes(dispRes.data.data.content || []);
      if (refRes.data?.data) setRefunds(refRes.data.data.content || []);
      if (jRes.data?.data) setJournal(jRes.data.data.content || []);
      if (batchRes.data?.data) setBatches(batchRes.data.data || []);
      if (anomRes.data?.data) setAnomalies(anomRes.data.data || []);
    } catch (err: any) {
      notify(err?.response?.data?.message || 'Erreur lors du chargement des données financières.', true);
    } finally {
      setRefreshing(false);
    }
  }, [paymentStatus, paymentQuery, fundStage, journalQuery]);

  useEffect(() => {
    loadAll();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadAll();
      }
    }, 15_000);
    return () => window.clearInterval(intervalId);
  }, [loadAll]);

  const handleWaveBalanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await financeApi.updateWaveBalance(Number(waveBalanceInput), waveBalanceNotes || undefined);
      setIsWaveBalanceModalOpen(false);
      notify('Solde réel Wave Business mis à jour.');
      loadAll();
    } catch (err: any) {
      notify(err?.response?.data?.message || 'Erreur lors de la mise à jour du solde Wave.', true);
    }
  };

  const primaryTabs: Array<{ id: FinanceTab; label: string; icon: React.ReactNode; badge?: number }> = [
    {
      id: 'payments',
      label: 'À encaisser',
      icon: <CheckCircle2 className="w-4 h-4" />,
      badge: dashboard
        ? dashboard.pendingVerificationCount + dashboard.infoRequestedCount + (dashboard.fundsVerifiedCount || 0)
        : 0,
    },
    {
      id: 'payouts',
      label: 'Vendeurs à payer',
      icon: <ArrowUpRight className="w-4 h-4" />,
      badge: dashboard?.pendingPayoutsCount || 0,
    },
    { id: 'dashboard', label: 'Résumé', icon: <LayoutDashboard className="w-4 h-4" /> },
  ];

  const advancedTabs: Array<{ id: FinanceTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'funds', label: 'Suivi par commande', icon: <Layers className="w-4 h-4" /> },
    { id: 'commissions', label: 'Commissions', icon: <Percent className="w-4 h-4" /> },
    {
      id: 'disputes',
      label: 'Litiges',
      icon: <AlertTriangle className="w-4 h-4" />,
      badge: dashboard?.openDisputesCount || 0,
    },
    {
      id: 'refunds',
      label: 'Remboursements',
      icon: <RotateCcw className="w-4 h-4" />,
      badge: dashboard?.pendingRefundsCount || 0,
    },
    { id: 'journal', label: 'Journal immuable', icon: <BookOpen className="w-4 h-4" /> },
    {
      id: 'reconciliation',
      label: 'Rapprochement Wave',
      icon: <FileSearch className="w-4 h-4" />,
      badge: dashboard?.openReconciliationAnomaliesCount || 0,
    },
  ];

  const advancedAlertCount =
    (dashboard?.openDisputesCount || 0) +
    (dashboard?.pendingRefundsCount || 0) +
    (dashboard?.openReconciliationAnomaliesCount || 0);

  return (
    <div className="min-h-screen bg-[#f8fafc] text-gray-800 pb-16">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30 shadow-xs">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to={isAdmin ? '/admin' : '/'}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-700"
              title={isAdmin ? 'Console Admin' : 'Accueil'}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isAdmin ? 'Console Admin' : 'Accueil'}</span>
            </Link>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black text-gray-900 flex items-center gap-2">
                <span className="px-1.5 sm:px-2 py-0.5 rounded-lg bg-purple-700 text-white text-[10px] font-black whitespace-nowrap">
                  WAVE BUSINESS
                </span>
                <span className="truncate">Gestion Finance</span>
              </h1>
              <p className="hidden sm:block text-[11px] text-gray-500">
                Opérateur : {user?.fullName} • {isAdmin ? 'Administrateur' : 'Gestionnaire Financier'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadAll}
              disabled={refreshing}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-700 inline-flex items-center gap-1.5 cursor-pointer"
              title="Actualiser"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualiser</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
              title="Se déconnecter"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 border-t border-gray-100 overflow-x-auto">
          <div className="flex items-center justify-between gap-2 py-2">
            <div className="flex items-center gap-1.5">
              {primaryTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap cursor-pointer transition-all ${
                    activeTab === t.id
                      ? 'bg-purple-700 text-white shadow-xs'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  {t.badge !== undefined && t.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                        activeTab === t.id ? 'bg-white text-purple-700' : 'bg-rose-600 text-white'
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowAdvancedTabs((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all border ${
                showAdvancedTabs || ADVANCED_FINANCE_TABS.includes(activeTab)
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Comptabilité avancée</span>
              {advancedAlertCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white">
                  {advancedAlertCount}
                </span>
              )}
              {showAdvancedTabs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showAdvancedTabs && (
            <div className="flex items-center gap-1.5 pb-2.5 pt-1 border-t border-gray-100 overflow-x-auto">
              {advancedTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                    activeTab === t.id
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-gray-600 bg-gray-50 hover:bg-gray-100'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  {t.badge !== undefined && t.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                        activeTab === t.id ? 'bg-white text-slate-900' : 'bg-rose-600 text-white'
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {dashboard && (dashboard.pendingVerificationCount > 0 || (dashboard.fundsVerifiedCount || 0) > 0) && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-amber-950 font-bold">
              <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4 animate-pulse" />
              </span>
              <div>
                <p className="font-black">
                  {dashboard.pendingVerificationCount + (dashboard.fundsVerifiedCount || 0)} paiement(s) Wave en attente de traitement
                </p>
                <p className="text-[11px] font-medium text-amber-800">
                  {dashboard.pendingVerificationCount} à vérifier sur Wave Business • {dashboard.fundsVerifiedCount || 0} fonds constatés prêts à valider • Actualisation auto (15 s)
                </p>
              </div>
            </div>
            {activeTab !== 'payments' && (
              <button
                type="button"
                onClick={() => {
                  setPaymentStatus('TO_PROCESS');
                  setActiveTab('payments');
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs cursor-pointer transition-colors"
              >
                Vérifier maintenant
              </button>
            )}
          </div>
        )}

        {dashboard && dashboard.pendingPayoutsCount > 0 && (
          <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-purple-950 font-bold">
              <span className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-4 h-4" />
              </span>
              <div>
                <p className="font-black">
                  {dashboard.pendingPayoutsCount} reversement(s) vendeur prêt(s) à envoyer ({formatFcfa(dashboard.dueToSellersAmount)} net)
                </p>
                <p className="text-[11px] font-medium text-purple-800">
                  Colis confirmés reçus par les clients — envoyez la part vendeur sur Wave Business puis enregistrez la référence.
                </p>
              </div>
            </div>
            {activeTab !== 'payouts' && (
              <button
                type="button"
                onClick={() => setActiveTab('payouts')}
                className="px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black text-xs cursor-pointer transition-colors"
              >
                Payer les vendeurs
              </button>
            )}
          </div>
        )}

        {feedback && (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-bold ${
              feedback.isError
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            {feedback.msg}
          </div>
        )}

        {activeTab === 'dashboard' && dashboard && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <KpiCard title="Paiements confirmés" value={formatFcfa(dashboard.confirmedPaymentsTotal)} sub="Encaissements validés sur Wave Business" accent="emerald" />
              <KpiCard title="Nombre total de transactions" value={String(dashboard.totalTransactionsCount)} sub="Transactions suivies en base" accent="purple" />
              <KpiCard
                title="Paiements en attente de vérification"
                value={`${dashboard.pendingVerificationCount} (${formatFcfa(dashboard.pendingVerificationAmount)})`}
                sub={`${dashboard.fundsVerifiedCount || 0} fonds vérifiés à valider • ${dashboard.infoRequestedCount} infos demandées`}
                accent="amber"
                onClick={() => setActiveTab('payments')}
              />
              <KpiCard
                title="Fonds commandes non réceptionnées"
                value={formatFcfa(dashboard.undeliveredOrdersFunds)}
                sub={`${dashboard.undeliveredOrdersCount} commande(s) en attente / livraison`}
                accent="cyan"
                onClick={() => setActiveTab('funds')}
              />
              <KpiCard
                title="Montants dus aux vendeurs"
                value={formatFcfa(dashboard.dueToSellersAmount)}
                sub={`${dashboard.pendingPayoutsCount} reversement(s) à exécuter`}
                accent="purple"
                onClick={() => setActiveTab('payouts')}
              />
              <KpiCard
                title="Reversements déjà effectués"
                value={formatFcfa(dashboard.completedPayoutsAmount)}
                sub={`${dashboard.completedPayoutsCount} virement(s) vérifié(s)`}
                accent="emerald"
              />
              <KpiCard
                title="Commissions RevibeFlip"
                value={formatFcfa(dashboard.generatedCommissionsAmount)}
                sub={`Réalisées : ${formatFcfa(dashboard.realizedCommissionsAmount)} (${dashboard.currentCommissionRate}%)`}
                accent="purple"
                onClick={() => setActiveTab('commissions')}
              />
              <KpiCard
                title="Remboursements effectués"
                value={formatFcfa(dashboard.refundedAmount)}
                sub={`${dashboard.refundsCompletedCount} clôturé(s) • ${dashboard.pendingRefundsCount} en attente`}
                accent="rose"
                onClick={() => setActiveTab('refunds')}
              />
              <KpiCard
                title="Transactions en litige"
                value={`${dashboard.openDisputesCount} (${formatFcfa(dashboard.disputedAmount)})`}
                sub="Reversement suspendu jusqu'à décision Admin"
                accent="rose"
                onClick={() => setActiveTab('disputes')}
              />
            </div>

            {/* Distinction RevibeFlip vs Wave Business */}
            <div className="bg-white rounded-3xl p-5 border border-gray-200 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-gray-900 flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-purple-700" />
                    <span>Distinction Comptabilité interne RevibeFlip vs Compte Wave Business</span>
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">{dashboard.accountingNotice}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWaveBalanceInput(
                      dashboard.waveBusinessReportedBalance != null
                        ? String(dashboard.waveBusinessReportedBalance)
                        : ''
                    );
                    setWaveBalanceNotes('');
                    setIsWaveBalanceModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black cursor-pointer"
                >
                  Déclarer le solde réel Wave Business
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-purple-50 border border-purple-200">
                  <span className="text-[10px] font-black text-purple-700 uppercase">Position théorique RevibeFlip</span>
                  <p className="text-lg font-black text-purple-950 mt-1">{formatFcfa(dashboard.revibeTrackedNetPosition)}</p>
                  <span className="text-[10px] text-purple-800">Encaissements confirmés - Reversements - Remboursements</span>
                </div>
                <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200">
                  <span className="text-[10px] font-black text-gray-600 uppercase">Solde réel Wave Business déclaré</span>
                  <p className="text-lg font-black text-gray-900 mt-1">
                    {dashboard.waveBusinessReportedBalance != null
                      ? formatFcfa(dashboard.waveBusinessReportedBalance)
                      : 'Non saisi'}
                  </p>
                  <span className="text-[10px] text-gray-500">
                    {dashboard.waveBalanceUpdatedAt
                      ? `Mis à jour le ${formatDateTimeFr(dashboard.waveBalanceUpdatedAt)} par ${dashboard.waveBalanceUpdatedBy}`
                      : 'Connectez-vous à Wave Business pour relever le solde réel'}
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200">
                  <span className="text-[10px] font-black text-gray-500 uppercase">Écart constaté (Wave - RevibeFlip)</span>
                  <p className={`text-lg font-black mt-1 ${
                    dashboard.balanceGap != null && dashboard.balanceGap !== 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}>
                    {dashboard.balanceGap != null ? formatFcfa(dashboard.balanceGap) : '—'}
                  </p>
                  <span className="text-[10px] text-gray-500 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-purple-700" />
                    <span>Utilisez le Rapprochement Wave pour expliquer tout écart.</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'payments' && (
          <PaymentsVerificationTab
            payments={payments}
            statusFilter={paymentStatus}
            setStatusFilter={setPaymentStatus}
            search={paymentQuery}
            setSearch={setPaymentQuery}
            counts={
              dashboard
                ? {
                    pendingVerification: dashboard.pendingVerificationCount,
                    fundsVerified: dashboard.fundsVerifiedCount || 0,
                    infoRequested: dashboard.infoRequestedCount,
                  }
                : undefined
            }
            onRefresh={loadAll}
            onNotify={notify}
          />
        )}

        {activeTab === 'funds' && (
          <FundsTrackingTab
            items={fundsTracking}
            stageFilter={fundStage}
            setStageFilter={setFundStage}
            accountingNotice={dashboard?.accountingNotice}
          />
        )}

        {activeTab === 'commissions' && (
          <CommissionsTab summary={commissionSummary} isAdmin={isAdmin} />
        )}

        {activeTab === 'payouts' && (
          <PayoutsTab payouts={payouts} onRefresh={loadAll} onNotify={notify} />
        )}

        {activeTab === 'disputes' && (
          <DisputesTab disputes={disputes} isAdmin={isAdmin} onRefresh={loadAll} onNotify={notify} />
        )}

        {activeTab === 'refunds' && (
          <RefundsTab refunds={refunds} isAdmin={isAdmin} onRefresh={loadAll} onNotify={notify} />
        )}

        {activeTab === 'journal' && (
          <JournalTab
            operations={journal}
            query={journalQuery}
            setQuery={setJournalQuery}
            onRefresh={loadAll}
            onNotify={notify}
          />
        )}

        {activeTab === 'reconciliation' && (
          <ReconciliationTab
            batches={batches}
            anomalies={anomalies}
            onRefresh={loadAll}
            onNotify={notify}
          />
        )}
      </main>

      <Modal
        isOpen={isWaveBalanceModalOpen}
        onClose={() => setIsWaveBalanceModalOpen(false)}
        title="Saisir le solde réel du compte Wave Business"
        maxWidthClassName="max-w-md"
      >
        <form onSubmit={handleWaveBalanceSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-gray-800 mb-1">Solde disponible constaté sur Wave Business (FCFA) *</label>
            <input
              type="number"
              min="0"
              required
              value={waveBalanceInput}
              onChange={(e) => setWaveBalanceInput(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-gray-800 mb-1">Observations</label>
            <textarea
              rows={2}
              value={waveBalanceNotes}
              onChange={(e) => setWaveBalanceNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsWaveBalanceModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 font-bold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black cursor-pointer"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

const KpiCard: React.FC<{
  title: string;
  value: string;
  sub: string;
  accent: 'purple' | 'emerald' | 'amber' | 'rose' | 'cyan';
  onClick?: () => void;
}> = ({ title, value, sub, accent, onClick }) => {
  const accentMap = {
    purple: 'border-purple-200 text-purple-800',
    emerald: 'border-emerald-200 text-emerald-800',
    amber: 'border-amber-200 text-amber-900',
    rose: 'border-rose-200 text-rose-800',
    cyan: 'border-purple-200 text-purple-900',
  }[accent];

  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-2xl p-4 border shadow-xs ${accentMap} ${onClick ? 'cursor-pointer hover:shadow-md transition-shadow' : ''}`}
    >
      <p className="text-[10px] font-black uppercase tracking-wider opacity-80">{title}</p>
      <p className="text-lg font-black mt-1 text-gray-900">{value}</p>
      <p className="text-[11px] text-gray-500 mt-0.5">{sub}</p>
    </div>
  );
};
