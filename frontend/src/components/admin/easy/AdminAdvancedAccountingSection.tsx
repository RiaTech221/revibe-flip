import React, { useState, useEffect, useCallback } from 'react';
import {
  Layers,
  Percent,
  AlertTriangle,
  RotateCcw,
  BookOpen,
  FileSearch,
  Wallet,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { financeApi } from '../../../services/api';
import {
  CommissionSummary,
  DisputeItem,
  FinanceDashboard,
  FinancialOperationItem,
  OrderFundTracking,
  ReconciliationAnomalyItem,
  ReconciliationBatchItem,
  RefundItem,
} from '../../../types';
import {
  CommissionsTab,
  DisputesTab,
  formatDateTimeFr,
  formatFcfa,
  FundsTrackingTab,
  JournalTab,
  ReconciliationTab,
  RefundsTab,
} from '../../finance/FinanceTabPanels';
import { Modal } from '../../common/Modal';

type AccountingSubTab =
  | 'funds'
  | 'commissions'
  | 'disputes'
  | 'refunds'
  | 'journal'
  | 'reconciliation';

interface AdminAdvancedAccountingSectionProps {
  isAdmin: boolean;
  financeDashboard: FinanceDashboard | null;
  onRefreshSummary: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const AdminAdvancedAccountingSection: React.FC<AdminAdvancedAccountingSectionProps> = ({
  isAdmin,
  financeDashboard,
  onRefreshSummary,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<AccountingSubTab>('funds');
  const [loading, setLoading] = useState(false);

  const [fundsTracking, setFundsTracking] = useState<OrderFundTracking[]>([]);
  const [fundStage, setFundStage] = useState('ALL');
  const [commissionSummary, setCommissionSummary] = useState<CommissionSummary | null>(null);
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [refunds, setRefunds] = useState<RefundItem[]>([]);
  const [journal, setJournal] = useState<FinancialOperationItem[]>([]);
  const [journalQuery, setJournalQuery] = useState('');
  const [batches, setBatches] = useState<ReconciliationBatchItem[]>([]);
  const [anomalies, setAnomalies] = useState<ReconciliationAnomalyItem[]>([]);

  const [isWaveBalanceModalOpen, setIsWaveBalanceModalOpen] = useState(false);
  const [waveBalanceInput, setWaveBalanceInput] = useState('');
  const [waveBalanceNotes, setWaveBalanceNotes] = useState('');

  const loadAccountingData = useCallback(async () => {
    setLoading(true);
    try {
      const [fundsRes, commRes, dispRes, refRes, jRes, batchRes, anomRes] = await Promise.all([
        financeApi.getFundsTracking(fundStage),
        financeApi.getCommissions(),
        financeApi.getDisputes({ size: 50 }),
        financeApi.getRefunds({ size: 50 }),
        financeApi.getJournal({ query: journalQuery || undefined, size: 80 }),
        financeApi.getReconciliationBatches(),
        financeApi.getReconciliationAnomalies(),
      ]);
      if (fundsRes.data?.data) setFundsTracking(fundsRes.data.data || []);
      if (commRes.data?.data) setCommissionSummary(commRes.data.data);
      if (dispRes.data?.data) setDisputes(dispRes.data.data.content || []);
      if (refRes.data?.data) setRefunds(refRes.data.data.content || []);
      if (jRes.data?.data) setJournal(jRes.data.data.content || []);
      if (batchRes.data?.data) setBatches(batchRes.data.data || []);
      if (anomRes.data?.data) setAnomalies(anomRes.data.data || []);
    } catch (err: any) {
      onNotify(
        err?.response?.data?.message || 'Erreur lors du chargement de la comptabilité avancée.',
        true
      );
    } finally {
      setLoading(false);
    }
  }, [fundStage, journalQuery, onNotify]);

  useEffect(() => {
    loadAccountingData();
  }, [loadAccountingData]);

  const handleRefreshAll = () => {
    loadAccountingData();
    onRefreshSummary();
  };

  const handleWaveBalanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await financeApi.updateWaveBalance(Number(waveBalanceInput), waveBalanceNotes || undefined);
      setIsWaveBalanceModalOpen(false);
      onNotify('Solde réel Wave Business mis à jour.');
      handleRefreshAll();
    } catch (err: any) {
      onNotify(
        err?.response?.data?.message || 'Erreur lors de la mise à jour du solde Wave.',
        true
      );
    }
  };

  const subTabs: Array<{
    id: AccountingSubTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'funds', label: 'Suivi par commande', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'commissions', label: 'Commissions', icon: <Percent className="w-3.5 h-3.5" /> },
    {
      id: 'disputes',
      label: 'Litiges financiers',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
      badge: financeDashboard?.openDisputesCount || 0,
    },
    {
      id: 'refunds',
      label: 'Remboursements',
      icon: <RotateCcw className="w-3.5 h-3.5" />,
      badge: financeDashboard?.pendingRefundsCount || 0,
    },
    { id: 'journal', label: 'Journal immuable', icon: <BookOpen className="w-3.5 h-3.5" /> },
    {
      id: 'reconciliation',
      label: 'Rapprochement Wave',
      icon: <FileSearch className="w-3.5 h-3.5" />,
      badge: financeDashboard?.openReconciliationAnomaliesCount || 0,
    },
  ];

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* En-tête + Solde Wave Business */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-cyan-200 shadow-xs space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-black text-gray-900 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-cyan-700" />
              <span>Comptabilité avancée Wave Business</span>
            </h2>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Suivi comptable détaillé, commissions, arbitrages, remboursements, journal immuable et rapprochement Wave.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={loading}
              className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setWaveBalanceInput(
                  financeDashboard?.waveBusinessReportedBalance != null
                    ? String(financeDashboard.waveBusinessReportedBalance)
                    : ''
                );
                setWaveBalanceNotes('');
                setIsWaveBalanceModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white font-black cursor-pointer"
            >
              Déclarer solde réel Wave
            </button>
          </div>
        </div>

        {financeDashboard && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200">
              <span className="text-[10px] font-black text-purple-700 uppercase">
                Position théorique RevibeFlip
              </span>
              <p className="text-lg font-black text-purple-950 mt-0.5">
                {formatFcfa(financeDashboard.revibeTrackedNetPosition)}
              </p>
              <span className="text-[10px] text-purple-800">
                Encaissements confirmés − Reversements − Remboursements
              </span>
            </div>
            <div className="p-3.5 rounded-2xl bg-cyan-50 border border-cyan-200">
              <span className="text-[10px] font-black text-cyan-700 uppercase">
                Solde réel Wave Business déclaré
              </span>
              <p className="text-lg font-black text-cyan-950 mt-0.5">
                {financeDashboard.waveBusinessReportedBalance != null
                  ? formatFcfa(financeDashboard.waveBusinessReportedBalance)
                  : 'Non saisi'}
              </p>
              <span className="text-[10px] text-cyan-800">
                {financeDashboard.waveBalanceUpdatedAt
                  ? `Mis à jour le ${formatDateTimeFr(financeDashboard.waveBalanceUpdatedAt)} par ${financeDashboard.waveBalanceUpdatedBy}`
                  : 'Saisissez le solde constaté sur Wave Business'}
              </span>
            </div>
            <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200">
              <span className="text-[10px] font-black text-gray-500 uppercase">
                Écart constaté (Wave − RevibeFlip)
              </span>
              <p
                className={`text-lg font-black mt-0.5 ${
                  financeDashboard.balanceGap != null && financeDashboard.balanceGap !== 0
                    ? 'text-rose-700'
                    : 'text-emerald-700'
                }`}
              >
                {financeDashboard.balanceGap != null ? formatFcfa(financeDashboard.balanceGap) : '—'}
              </p>
              <span className="text-[10px] text-gray-500 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-purple-700" />
                <span>Utilisez le Rapprochement Wave pour expliquer tout écart.</span>
              </span>
            </div>
          </div>
        )}

        {/* Sous-onglets comptabilité */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-gray-100">
          {subTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                subTab === t.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.badge !== undefined && t.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    subTab === t.id ? 'bg-white text-slate-900' : 'bg-rose-600 text-white'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'funds' && (
        <FundsTrackingTab
          items={fundsTracking}
          stageFilter={fundStage}
          setStageFilter={setFundStage}
          accountingNotice={financeDashboard?.accountingNotice}
        />
      )}

      {subTab === 'commissions' && (
        <CommissionsTab summary={commissionSummary} isAdmin={isAdmin} />
      )}

      {subTab === 'disputes' && (
        <DisputesTab
          disputes={disputes}
          isAdmin={isAdmin}
          onRefresh={handleRefreshAll}
          onNotify={onNotify}
        />
      )}

      {subTab === 'refunds' && (
        <RefundsTab
          refunds={refunds}
          isAdmin={isAdmin}
          onRefresh={handleRefreshAll}
          onNotify={onNotify}
        />
      )}

      {subTab === 'journal' && (
        <JournalTab
          operations={journal}
          query={journalQuery}
          setQuery={setJournalQuery}
          onRefresh={handleRefreshAll}
          onNotify={onNotify}
        />
      )}

      {subTab === 'reconciliation' && (
        <ReconciliationTab
          batches={batches}
          anomalies={anomalies}
          onRefresh={handleRefreshAll}
          onNotify={onNotify}
        />
      )}

      <Modal
        isOpen={isWaveBalanceModalOpen}
        onClose={() => setIsWaveBalanceModalOpen(false)}
        title="Saisir le solde réel du compte Wave Business"
        maxWidthClassName="max-w-md"
      >
        <form onSubmit={handleWaveBalanceSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-gray-800 mb-1">
              Solde disponible constaté sur Wave Business (FCFA) *
            </label>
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
              className="px-4 py-2 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white font-black cursor-pointer"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
