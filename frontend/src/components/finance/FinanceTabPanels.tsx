import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  MessageSquarePlus,
  Eye,
  Download,
  Plus,
  AlertTriangle,
  ShieldCheck,
  Upload,
  Check,
  FileSearch,
  Wallet,
  Copy,
  Search,
  X,
} from 'lucide-react';
import {
  AdminPayment,
  CommissionSummary,
  DisputeDecisionType,
  DisputeItem,
  FinancialOperationItem,
  OrderFundTracking,
  ReconciliationAnomalyItem,
  ReconciliationBatchItem,
  RefundItem,
  SellerPayoutItem,
} from '../../types';
import { financeApi, uploadApi, WaveStatementLineInput } from '../../services/api';
import { Modal } from '../common/Modal';
import { formatImageUrl } from '../../utils/imageUrl';

export const formatFcfa = (amount?: number | null) =>
  `${new Intl.NumberFormat('fr-FR').format(Math.round(amount || 0))} FCFA`;

export const formatDateTimeFr = (iso?: string | null) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

// =========================================================================
// 1. VERIFICATION MANUELLE PAIEMENTS WAVE
// =========================================================================
export const PaymentsVerificationTab: React.FC<{
  payments: AdminPayment[];
  statusFilter: string;
  setStatusFilter: (s: string) => void;
  search: string;
  setSearch: (q: string) => void;
  counts?: {
    pendingVerification: number;
    fundsVerified: number;
    infoRequested: number;
  };
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}> = ({ payments, statusFilter, setStatusFilter, search, setSearch, counts, onRefresh, onNotify }) => {
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [decisionModal, setDecisionModal] = useState<{
    mode: 'CONFIRM' | 'REJECT' | 'INFO';
    payment: AdminPayment;
  } | null>(null);
  const [decisionMessage, setDecisionMessage] = useState('');
  const [verifiedRefOverride, setVerifiedRefOverride] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const visiblePayments = payments.filter((p) => {
    if (statusFilter === 'TO_PROCESS') {
      return (
        p.status === 'PENDING_VERIFICATION' ||
        p.status === 'FUNDS_VERIFIED' ||
        p.status === 'INFO_REQUESTED'
      );
    }
    if (statusFilter === 'ALL') {
      // Masquer les brouillons INITIATED (acheteurs qui ont juste cliqué sur le lien Wave sans confirmer)
      return p.status !== 'INITIATED';
    }
    return p.status === statusFilter;
  });

  const toProcessTotalCount = counts
    ? counts.pendingVerification + counts.fundsVerified + counts.infoRequested
    : visiblePayments.filter((p) =>
        ['PENDING_VERIFICATION', 'FUNDS_VERIFIED', 'INFO_REQUESTED'].includes(p.status)
      ).length;

  const copyText = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const statusLabelFr = (status: string) => {
    switch (status) {
      case 'PENDING_VERIFICATION':
        return 'À vérifier sur Wave';
      case 'FUNDS_VERIFIED':
        return 'Fonds vérifiés (Étape 1)';
      case 'INFO_REQUESTED':
        return 'Infos demandées';
      case 'SUCCESS':
        return 'Validé';
      case 'REJECTED':
        return 'Rejeté';
      case 'FAILED':
        return 'Échoué';
      case 'REFUNDED':
        return 'Remboursé';
      case 'INITIATED':
        return 'En attente client';
      default:
        return status;
    }
  };

  const rowAccentClass = (status: string) => {
    switch (status) {
      case 'PENDING_VERIFICATION':
        return 'border-l-4 border-l-amber-500 bg-amber-50/20';
      case 'FUNDS_VERIFIED':
        return 'border-l-4 border-l-purple-600 bg-purple-50/20';
      case 'INFO_REQUESTED':
        return 'border-l-4 border-l-amber-500';
      case 'SUCCESS':
        return 'border-l-4 border-l-emerald-500';
      case 'REJECTED':
        return 'border-l-4 border-l-rose-400';
      default:
        return 'border-l-4 border-l-transparent';
    }
  };

  const openModal = (mode: 'CONFIRM' | 'REJECT' | 'INFO', p: AdminPayment) => {
    setDecisionModal({ mode, payment: p });
    setDecisionMessage('');
    setVerifiedRefOverride(p.waveTransactionReference || '');
  };

  const handleDecisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionModal) return;
    setSubmitting(true);
    try {
      const { mode, payment } = decisionModal;
      if (mode === 'CONFIRM') {
        await financeApi.confirmPayment(payment.id, {
          message: decisionMessage.trim() || undefined,
          verifiedWaveReference: verifiedRefOverride.trim() || undefined,
          collectedAmount: payment.totalAmount,
        });
        onNotify(`Paiement confirmé en 1 clic pour la commande ${payment.orderNumber}.`);
      } else if (mode === 'REJECT') {
        await financeApi.rejectPayment(payment.id, { message: decisionMessage.trim() });
        onNotify(`Paiement refusé pour la commande ${payment.orderNumber}.`);
      } else {
        await financeApi.requestPaymentInfo(payment.id, { message: decisionMessage.trim() });
        onNotify(`Demande de précision envoyée pour ${payment.orderNumber}.`);
      }
      setDecisionModal(null);
      onRefresh();
    } catch (err: any) {
      onNotify(err?.response?.data?.message || 'Erreur lors du traitement du paiement.', true);
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case 'PENDING_VERIFICATION':
        return 'bg-amber-100 text-amber-900';
      case 'FUNDS_VERIFIED':
        return 'bg-purple-100 text-purple-900';
      case 'INFO_REQUESTED':
        return 'bg-amber-100 text-amber-900';
      case 'SUCCESS':
        return 'bg-emerald-100 text-emerald-800';
      case 'REJECTED':
      case 'FAILED':
        return 'bg-rose-100 text-rose-800';
      case 'REFUNDED':
        return 'bg-slate-200 text-slate-800';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white rounded-2xl p-4 border border-gray-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'TO_PROCESS', label: 'À encaisser', count: toProcessTotalCount },
              { id: 'SUCCESS', label: 'Confirmés' },
              { id: 'REJECTED', label: 'Refusés' },
              { id: 'REFUNDED', label: 'Remboursés' },
              { id: 'ALL', label: 'Historique' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-black cursor-pointer transition-colors ${
                  statusFilter === f.id
                    ? 'bg-purple-700 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <span>{f.label}</span>
                {f.count !== undefined && f.count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                      statusFilter === f.id ? 'bg-white text-purple-700' : 'bg-amber-500 text-white'
                    }`}
                  >
                    {f.count}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par téléphone, acheteur, commande..."
              className="pl-8 pr-8 py-2 rounded-xl bg-gray-50 border border-gray-200 font-medium w-full focus:outline-none focus:bg-white focus:border-purple-600"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="p-1 text-gray-400 hover:text-gray-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                title="Effacer la recherche"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500 pt-1 border-t border-gray-100">
          <span>
            <strong className="text-gray-800">{visiblePayments.length}</strong> paiement(s) affiché(s) — Vérifiez simplement <strong>Montant total + Numéro Wave + Heure</strong> sur votre application Wave Business, puis cliquez sur <strong>Confirmer</strong>.
          </span>
        </div>
      </div>

      {visiblePayments.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-gray-400 font-semibold">
          {statusFilter === 'TO_PROCESS'
            ? 'Aucun paiement Wave en attente de confirmation pour le moment.'
            : 'Aucun paiement ne correspond à ce filtre.'}
        </div>
      ) : (
        <div className="space-y-3">
          {visiblePayments.map((p) => {
            const canReview =
              p.status === 'PENDING_VERIFICATION' ||
              p.status === 'FUNDS_VERIFIED' ||
              p.status === 'INFO_REQUESTED';
            const displayPhone = p.payerPhoneNumber || p.buyerPhone || '—';
            const declaredAt = p.proofSubmittedAt || p.createdAt;
            const deliveryText =
              p.deliveryFee && p.deliveryFee > 0
                ? `Livr. ${formatFcfa(p.deliveryFee)}`
                : 'Main propre (0 FCFA)';
            return (
              <div
                key={p.id}
                className={`bg-white rounded-2xl border border-gray-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${rowAccentClass(p.status)}`}
              >
                {/* Montant total reçu sur Wave */}
                <div className="min-w-[190px]">
                  <span className="text-[10px] font-black uppercase tracking-wide text-gray-400">
                    Montant à recevoir sur Wave
                  </span>
                  <p className="text-xl font-black text-purple-700 leading-tight mt-0.5">
                    {formatFcfa(p.totalAmount)}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Article {formatFcfa(p.itemPrice)} + Valid. {formatFcfa(p.validationFee)} + {deliveryText}
                  </p>
                </div>

                {/* Acheteur + Tél Wave + Heure */}
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <p className="font-black text-gray-900 text-sm">{p.buyerName}</p>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-50 border border-purple-200">
                      <span className="text-[10px] font-bold text-purple-700">Wave :</span>
                      <span className="font-mono font-black text-purple-950 text-xs">{displayPhone}</span>
                      {displayPhone !== '—' && (
                        <button
                          type="button"
                          onClick={() => copyText(displayPhone, `ph-${p.id}`)}
                          className="p-0.5 rounded hover:bg-purple-100 text-purple-700 cursor-pointer"
                          title="Copier le numéro Wave"
                        >
                          {copiedKey === `ph-${p.id}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-500">
                      Heure : <strong className="text-gray-700">{formatDateTimeFr(declaredAt)}</strong>
                    </p>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-black text-gray-900">{p.orderNumber}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${statusBadge(p.status)}`}>
                        {statusLabelFr(p.status)}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600 truncate max-w-[260px]">
                      {p.productTitle} • Vendeur : {p.sellerName}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {p.waveTransactionReference && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-100 text-gray-800 font-mono text-[10px] font-bold">
                          Réf. {p.waveTransactionReference}
                          <button
                            type="button"
                            onClick={() => copyText(p.waveTransactionReference!, `wave-${p.id}`)}
                            className="p-0.5 hover:text-purple-700 cursor-pointer"
                            title="Copier la référence Wave"
                          >
                            {copiedKey === `wave-${p.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </span>
                      )}
                      {p.proofImageUrl && (
                        <button
                          type="button"
                          onClick={() => setProofPreviewUrl(p.proofImageUrl!)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Voir capture</span>
                        </button>
                      )}
                    </div>
                    {p.validatedByName && (
                      <p className="text-[10px] text-emerald-700 font-semibold">
                        Confirmé par {p.validatedByName}
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions 1 clic */}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end gap-2 w-full lg:w-auto shrink-0 pt-1 lg:pt-0 border-t border-gray-100 lg:border-t-0">
                  {canReview ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openModal('CONFIRM', p)}
                        className="min-h-[44px] sm:min-h-0 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Confirmer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openModal('REJECT', p)}
                        className="min-h-[44px] sm:min-h-0 px-3.5 py-2.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Refuser</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openModal('INFO', p)}
                        className="col-span-2 sm:col-span-1 min-h-[40px] sm:min-h-0 px-2.5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        title="Demander une précision à l'acheteur"
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                        <span>Précision</span>
                      </button>
                    </>
                  ) : (
                    <span className="col-span-2 text-center sm:text-right text-[11px] font-bold text-gray-400 px-2 py-1">Traité</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview capture */}
      <Modal
        isOpen={Boolean(proofPreviewUrl)}
        onClose={() => setProofPreviewUrl(null)}
        title="Justificatif de paiement transmis par l'acheteur"
        subtitle="Vérifiez toujours l'encaissement réel sur votre application Wave Business."
        maxWidthClassName="max-w-lg"
      >
        {proofPreviewUrl && (
          <img
            src={formatImageUrl(proofPreviewUrl)}
            alt="Capture Wave"
            className="w-full max-h-[65vh] object-contain rounded-2xl border border-gray-200 bg-gray-50"
          />
        )}
      </Modal>

      {/* Modale décision paiement */}
      <Modal
        isOpen={Boolean(decisionModal)}
        onClose={() => !submitting && setDecisionModal(null)}
        title={
          decisionModal?.mode === 'CONFIRM'
            ? `Confirmer le paiement — ${decisionModal.payment.orderNumber}`
            : decisionModal?.mode === 'REJECT'
            ? `Refuser le paiement — ${decisionModal?.payment.orderNumber}`
            : `Demander une précision — ${decisionModal?.payment.orderNumber}`
        }
        maxWidthClassName="max-w-md"
      >
        {decisionModal && (
          <form onSubmit={handleDecisionSubmit} className="space-y-3.5 text-xs">
            <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 space-y-1.5">
              <p className="text-sm font-black text-gray-900">
                Montant Wave attendu :{' '}
                <span className="text-purple-700">{formatFcfa(decisionModal.payment.totalAmount)}</span>
              </p>
              <p className="text-gray-700">
                Acheteur : <strong>{decisionModal.payment.buyerName}</strong> • Tél. Wave :{' '}
                <span className="font-mono font-black text-purple-900">
                  {decisionModal.payment.payerPhoneNumber || decisionModal.payment.buyerPhone || '—'}
                </span>
              </p>
              {decisionModal.payment.waveTransactionReference && (
                <p className="text-gray-600">
                  Référence Wave :{' '}
                  <span className="font-mono font-bold">{decisionModal.payment.waveTransactionReference}</span>
                </p>
              )}
            </div>

            {decisionModal.mode === 'CONFIRM' ? (
              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Référence Wave constatée (facultatif)
                </label>
                <input
                  type="text"
                  value={verifiedRefOverride}
                  onChange={(e) => setVerifiedRefOverride(e.target.value)}
                  placeholder="Facultatif — laissez vide si non nécessaire"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
                />
              </div>
            ) : (
              <div>
                <label className="block font-bold text-gray-800 mb-1">
                  {decisionModal.mode === 'REJECT'
                    ? 'Motif du refus *'
                    : 'Précisions demandées à l’acheteur *'}
                </label>
                <textarea
                  rows={3}
                  required
                  value={decisionMessage}
                  onChange={(e) => setDecisionMessage(e.target.value)}
                  placeholder="Expliquez clairement la raison à l’acheteur..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-200"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDecisionModal(null)}
                className="px-4 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`px-5 py-2.5 rounded-xl text-white font-black cursor-pointer ${
                  decisionModal.mode === 'CONFIRM'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : decisionModal.mode === 'REJECT'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {submitting
                  ? 'Traitement...'
                  : decisionModal.mode === 'CONFIRM'
                  ? `Oui, reçu ${formatFcfa(decisionModal.payment.totalAmount)}`
                  : decisionModal.mode === 'REJECT'
                  ? 'Confirmer le refus'
                  : 'Envoyer'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

// =========================================================================
// 2. SUIVI DES FONDS PAR COMMANDE
// =========================================================================
export const FundsTrackingTab: React.FC<{
  items: OrderFundTracking[];
  stageFilter: string;
  setStageFilter: (s: string) => void;
  accountingNotice?: string;
}> = ({ items, stageFilter, setStageFilter, accountingNotice }) => {
  return (
    <div className="space-y-4 text-xs">
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {accountingNotice ||
            "Suivi comptable interne RevibeFlip uniquement : le statut « En attente » ne bloque pas techniquement l'argent sur Wave Business."}
        </p>
      </div>

      <div className="bg-white rounded-2xl p-3.5 border border-gray-200 flex flex-wrap gap-1.5">
        {[
          { id: 'ALL', label: 'Toutes les commandes' },
          { id: 'PENDING_VERIFICATION', label: 'En attente vérif.' },
          { id: 'FUNDS_VERIFIED', label: 'Fonds vérifiés' },
          { id: 'ACTIVE_ORDER', label: 'En attente livraison' },
          { id: 'DELIVERY_CONFIRMED', label: 'Livrées (attente confirmation)' },
          { id: 'DUE_TO_SELLER', label: 'Dû au vendeur' },
          { id: 'PAYOUT_COMPLETED', label: 'Reversé' },
          { id: 'DISPUTED', label: 'En litige' },
          { id: 'REFUNDED', label: 'Remboursé' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setStageFilter(f.id)}
            className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
              stageFilter === f.id ? 'bg-purple-700 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200 text-[10px] font-black text-gray-500 uppercase">
              <tr>
                <th className="p-3.5">Commande</th>
                <th className="p-3.5">Acheteur / Vendeur</th>
                <th className="p-3.5">Payé total</th>
                <th className="p-3.5">Commission</th>
                <th className="p-3.5">Net vendeur</th>
                <th className="p-3.5">Remboursé</th>
                <th className="p-3.5">Position interne des fonds</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-400">
                    Aucune ligne pour ce filtre.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr key={row.orderId} className="hover:bg-purple-50/20">
                    <td className="p-3.5">
                      <p className="font-mono font-black text-gray-900">{row.orderNumber}</p>
                      <p className="text-[11px] text-gray-500 truncate max-w-[170px]">{row.productTitle}</p>
                      {row.waveReference && (
                        <p className="text-[10px] font-mono text-purple-800">Wave : {row.waveReference}</p>
                      )}
                    </td>
                    <td className="p-3.5">
                      <p className="font-bold text-gray-900">Ach : {row.buyerName}</p>
                      <p className="text-[11px] text-gray-600">Vend : {row.sellerName}</p>
                    </td>
                    <td className="p-3.5 font-black text-gray-900">{formatFcfa(row.totalPaid)}</td>
                    <td className="p-3.5 font-bold text-purple-700">
                      {formatFcfa(row.platformCommission)}
                      <span className="block text-[10px] text-gray-400">
                        ({row.commissionRateApplied || 20}%)
                      </span>
                    </td>
                    <td className="p-3.5 font-bold text-emerald-700">{formatFcfa(row.sellerPayoutNet)}</td>
                    <td className="p-3.5 font-bold text-rose-700">
                      {row.refundedAmount > 0 ? formatFcfa(row.refundedAmount) : '—'}
                    </td>
                    <td className="p-3.5">
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 text-[10px] font-black">
                        {row.fundStageLabel}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 3. COMMISSIONS REVIBEFLIP
// =========================================================================
export const CommissionsTab: React.FC<{
  summary: CommissionSummary | null;
  isAdmin: boolean;
}> = ({ summary, isAdmin }) => {
  if (!summary) return null;
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-gray-200">
          <p className="text-[10px] font-black text-gray-400 uppercase">Taux actuel appliqué</p>
          <p className="text-xl font-black text-purple-700 mt-1">{summary.currentCommissionRate} %</p>
          <p className="text-[11px] text-gray-500 mt-1">
            Figé à la commande (aucune modification rétroactive).
            {isAdmin && ' Modifiable dans Admin > Paramètres.'}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-gray-200">
          <p className="text-[10px] font-black text-gray-400 uppercase">Commissions générées</p>
          <p className="text-xl font-black text-gray-900 mt-1">{formatFcfa(summary.totalGeneratedCommissions)}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-emerald-200">
          <p className="text-[10px] font-black text-emerald-700 uppercase">Commissions comptabilisées</p>
          <p className="text-xl font-black text-emerald-700 mt-1">{formatFcfa(summary.totalAccountedCommissions)}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-rose-200">
          <p className="text-[10px] font-black text-rose-700 uppercase">Litigieuses ou remboursées</p>
          <p className="text-xl font-black text-rose-700 mt-1">{formatFcfa(summary.totalRefundedOrDisputedCommissions)}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200 text-[10px] font-black text-gray-500 uppercase">
              <tr>
                <th className="p-3.5">Commande</th>
                <th className="p-3.5">Vendeur</th>
                <th className="p-3.5">Prix produit</th>
                <th className="p-3.5">Taux figé</th>
                <th className="p-3.5">Commission RevibeFlip</th>
                <th className="p-3.5">Net vendeur</th>
                <th className="p-3.5">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {summary.items.map((it) => (
                <tr key={it.orderId} className="hover:bg-purple-50/20">
                  <td className="p-3.5">
                    <p className="font-mono font-black text-gray-900">{it.orderNumber}</p>
                    <p className="text-[11px] text-gray-500 truncate max-w-[170px]">{it.productTitle}</p>
                  </td>
                  <td className="p-3.5 font-bold text-gray-800">{it.sellerName}</td>
                  <td className="p-3.5 font-bold text-gray-900">{formatFcfa(it.salePrice)}</td>
                  <td className="p-3.5 font-black text-purple-700">{it.commissionRateApplied} %</td>
                  <td className="p-3.5 font-black text-purple-900">{formatFcfa(it.commissionAmount)}</td>
                  <td className="p-3.5 font-bold text-emerald-700">{formatFcfa(it.sellerNetAmount)}</td>
                  <td className="p-3.5">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                        it.commissionStatus === 'ACCOUNTED_REALIZED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : it.commissionStatus === 'REFUNDED_OR_DISPUTED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {it.commissionStatus === 'ACCOUNTED_REALIZED'
                        ? 'Comptabilisée'
                        : it.commissionStatus === 'REFUNDED_OR_DISPUTED'
                        ? 'Remboursée / Litige'
                        : 'En attente livraison'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 4. REVERSEMENTS VENDEURS MANUELS WAVE
// =========================================================================
export const PayoutsTab: React.FC<{
  payouts: SellerPayoutItem[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}> = ({ payouts, onRefresh, onNotify }) => {
  const [selectedPayout, setSelectedPayout] = useState<SellerPayoutItem | null>(null);
  const [payoutFilter, setPayoutFilter] = useState<'PENDING' | 'COMPLETED' | 'BLOCKED' | 'ALL'>('PENDING');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [amountSent, setAmountSent] = useState('');
  const [waveRef, setWaveRef] = useState('');
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [beneficiaryPhone, setBeneficiaryPhone] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [transferVerified, setTransferVerified] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const copyPayoutText = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Ignorer
    }
  };

  const pendingPayoutsCount = payouts.filter(
    (p) => !p.blockedByDispute && (p.status === 'PENDING' || p.status === 'MANUAL_REQUIRED')
  ).length;
  const blockedPayoutsCount = payouts.filter((p) => p.blockedByDispute).length;
  const filteredPayouts = payouts.filter((p) => {
    if (payoutFilter === 'PENDING') {
      return !p.blockedByDispute && (p.status === 'PENDING' || p.status === 'MANUAL_REQUIRED');
    }
    if (payoutFilter === 'COMPLETED') {
      return p.status === 'COMPLETED';
    }
    if (payoutFilter === 'BLOCKED') {
      return p.blockedByDispute;
    }
    return true;
  });

  const openCompleteModal = (sp: SellerPayoutItem) => {
    setSelectedPayout(sp);
    setAmountSent(String(sp.netAmount));
    setWaveRef('');
    setBeneficiaryName(sp.beneficiaryName);
    setBeneficiaryPhone(sp.beneficiaryPhone);
    setProofUrl('');
    setNotes('');
    setTransferVerified(true);
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadApi.uploadFile(file, 'payouts');
      if (res.data?.data) setProofUrl(res.data.data);
    } catch {
      onNotify('Erreur lors du téléversement de la preuve.', true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPayout) return;
    setSubmitting(true);
    try {
      await financeApi.completePayout(selectedPayout.id, {
        amountSent: Number(amountSent),
        waveTransferReference: waveRef.trim() || undefined,
        beneficiaryName: beneficiaryName.trim(),
        beneficiaryPhone: beneficiaryPhone.trim(),
        proofImageUrl: proofUrl || undefined,
        notes: notes.trim() || undefined,
        transferVerified,
      });
      onNotify(`Reversement validé pour la commande ${selectedPayout.orderNumber}.`);
      setSelectedPayout(null);
      onRefresh();
    } catch (err: any) {
      onNotify(err?.response?.data?.message || "Impossible d'enregistrer ce reversement.", true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200 text-purple-950 flex items-center gap-2.5">
        <ShieldCheck className="w-4 h-4 text-purple-700 shrink-0" />
        <span>
          Protection anti-doublon active : un seul reversement peut être effectué par commande, et tout litige bloque automatiquement le paiement vendeur.
        </span>
      </div>

      <div className="bg-white rounded-2xl p-3.5 border border-gray-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'PENDING' as const, label: 'À envoyer aux vendeurs', count: pendingPayoutsCount },
            { id: 'COMPLETED' as const, label: 'Effectués' },
            { id: 'BLOCKED' as const, label: 'Bloqués (Litige)', count: blockedPayoutsCount },
            { id: 'ALL' as const, label: 'Tous' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setPayoutFilter(f.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold cursor-pointer transition-colors ${
                payoutFilter === f.id
                  ? 'bg-purple-700 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <span>{f.label}</span>
              {f.count !== undefined && f.count > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    payoutFilter === f.id ? 'bg-white text-purple-700' : 'bg-purple-600 text-white'
                  }`}
                >
                  {f.count}
                </span>
              )}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-gray-500">
          Cliquez sur Copier pour coller le numéro Wave et le montant net directement dans Wave Business.
        </span>
      </div>

      {/* Vue cartes mobile (< md) */}
      <div className="md:hidden space-y-3">
        {filteredPayouts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-gray-400 font-semibold">
            Aucune demande de reversement dans cette catégorie.
          </div>
        ) : (
          filteredPayouts.map((sp) => {
            const isPending = !sp.blockedByDispute && (sp.status === 'PENDING' || sp.status === 'MANUAL_REQUIRED');
            return (
              <div
                key={`mobile-payout-${sp.id}`}
                className={`bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3 ${
                  isPending
                    ? 'border-l-4 border-l-purple-600'
                    : sp.blockedByDispute
                    ? 'border-l-4 border-l-rose-500'
                    : 'border-l-4 border-l-emerald-500'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono font-black text-gray-900">{sp.orderNumber}</p>
                    <p className="font-bold text-gray-800 text-sm mt-0.5">{sp.sellerName}</p>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-black ${
                      sp.status === 'COMPLETED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : sp.blockedByDispute
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {sp.blockedByDispute ? 'Bloqué (Litige)' : sp.statusLabel}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-purple-50 border border-purple-200">
                  <div>
                    <span className="block text-[10px] font-bold text-purple-700">Tél. Wave vendeur</span>
                    <span className="font-mono text-xs font-black text-purple-950">{sp.beneficiaryPhone}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyPayoutText(sp.beneficiaryPhone, `mph-${sp.id}`)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white border border-purple-200 text-purple-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === `mph-${sp.id}` ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                  <div>
                    <span className="block text-[10px] font-bold text-emerald-800">Net à envoyer</span>
                    <span className="text-base font-black text-emerald-700">{formatFcfa(sp.netAmount)}</span>
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      Vente {formatFcfa(sp.salePrice)} − Comm. {formatFcfa(sp.platformCommission)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyPayoutText(String(Math.round(sp.netAmount || 0)), `mamt-${sp.id}`)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-700 font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedKey === `mamt-${sp.id}` ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Montant</span>
                      </>
                    )}
                  </button>
                </div>

                {sp.waveTransferReference && (
                  <p className="font-mono text-[10px] text-purple-800">
                    Wave : {sp.waveTransferReference} • {sp.operatorName}
                  </p>
                )}

                {sp.status === 'PENDING' || sp.status === 'MANUAL_REQUIRED' ? (
                  <button
                    type="button"
                    disabled={sp.blockedByDispute}
                    onClick={() => openCompleteModal(sp)}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs disabled:opacity-40 cursor-pointer"
                  >
                    Marquer payé
                  </button>
                ) : (
                  <p className="text-[11px] text-gray-500 text-right font-semibold">
                    {sp.completedAt ? `Effectué le ${formatDateTimeFr(sp.completedAt)}` : 'Effectué'}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Vue tableau desktop (>= md) */}
      <div className="hidden md:block bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200 text-[10px] font-black text-gray-500 uppercase">
              <tr>
                <th className="p-3.5">Commande / Vendeur &amp; Tél. Wave</th>
                <th className="p-3.5">Prix vente</th>
                <th className="p-3.5">Commission (20 %)</th>
                <th className="p-3.5">Net à envoyer</th>
                <th className="p-3.5">Statut / Réf. Wave</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredPayouts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-400">
                    Aucune demande de reversement dans cette catégorie.
                  </td>
                </tr>
              ) : (
                filteredPayouts.map((sp) => {
                  const isPending = !sp.blockedByDispute && (sp.status === 'PENDING' || sp.status === 'MANUAL_REQUIRED');
                  return (
                  <tr
                    key={sp.id}
                    className={`hover:bg-purple-50/30 ${
                      isPending
                        ? 'border-l-4 border-l-purple-600 bg-purple-50/15'
                        : sp.blockedByDispute
                        ? 'border-l-4 border-l-rose-500 bg-rose-50/15'
                        : 'border-l-4 border-l-emerald-500'
                    }`}
                  >
                    <td className="p-3.5">
                      <p className="font-mono font-black text-gray-900">{sp.orderNumber}</p>
                      <p className="font-bold text-gray-800">{sp.sellerName}</p>
                      <div className="inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded-md bg-purple-50 border border-purple-200">
                        <span className="font-mono text-[11px] font-bold text-purple-900">{sp.beneficiaryPhone}</span>
                        <button
                          type="button"
                          onClick={() => copyPayoutText(sp.beneficiaryPhone, `ph-${sp.id}`)}
                          className="p-0.5 rounded hover:bg-purple-100 text-purple-700 cursor-pointer"
                          title="Copier le numéro Wave vendeur"
                        >
                          {copiedKey === `ph-${sp.id}` ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="p-3.5 font-bold text-gray-900 whitespace-nowrap">{formatFcfa(sp.salePrice)}</td>
                    <td className="p-3.5 font-bold text-purple-700 whitespace-nowrap">{formatFcfa(sp.platformCommission)}</td>
                    <td className="p-3.5 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-sm font-black text-emerald-700">{formatFcfa(sp.netAmount)}</span>
                        <button
                          type="button"
                          onClick={() => copyPayoutText(String(Math.round(sp.netAmount || 0)), `amt-${sp.id}`)}
                          className="p-1 rounded hover:bg-emerald-50 text-emerald-700 cursor-pointer"
                          title="Copier le montant net"
                        >
                          {copiedKey === `amt-${sp.id}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-black ${
                          sp.status === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : sp.blockedByDispute
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {sp.blockedByDispute ? 'Bloqué (Litige)' : sp.statusLabel}
                      </span>
                      {sp.waveTransferReference && (
                        <p className="font-mono text-[10px] text-purple-800 mt-1">
                          Wave : {sp.waveTransferReference} • {sp.operatorName}
                        </p>
                      )}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      {sp.status === 'PENDING' || sp.status === 'MANUAL_REQUIRED' ? (
                        <button
                          type="button"
                          disabled={sp.blockedByDispute}
                          onClick={() => openCompleteModal(sp)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black disabled:opacity-40 cursor-pointer"
                        >
                          Marquer payé
                        </button>
                      ) : (
                        <span className="text-[11px] text-gray-500">
                          {sp.completedAt ? formatDateTimeFr(sp.completedAt) : 'Effectué'}
                        </span>
                      )}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={Boolean(selectedPayout)}
        onClose={() => !submitting && setSelectedPayout(null)}
        title={`Enregistrer le reversement — ${selectedPayout?.orderNumber}`}
        subtitle="Effectuez le virement sur Wave Business avant de valider cette fiche."
        maxWidthClassName="max-w-md"
      >
        {selectedPayout && (
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-gray-800 mb-1">Montant envoyé (FCFA) *</label>
                <input
                  type="number"
                  required
                  value={amountSent}
                  onChange={(e) => setAmountSent(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-800 mb-1">Référence Wave (facultatif)</label>
                <input
                  type="text"
                  value={waveRef}
                  onChange={(e) => setWaveRef(e.target.value)}
                  placeholder="Facultatif (auto si vide)"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-gray-800 mb-1">Bénéficiaire *</label>
                <input
                  type="text"
                  required
                  value={beneficiaryName}
                  onChange={(e) => setBeneficiaryName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-800 mb-1">Téléphone Wave *</label>
                <input
                  type="text"
                  required
                  value={beneficiaryPhone}
                  onChange={(e) => setBeneficiaryPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200"
                />
              </div>
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">Preuve facultative</label>
              <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-dashed border-gray-300 cursor-pointer font-bold">
                <Upload className="w-4 h-4 text-purple-700" />
                <span>{proofUrl ? 'Preuve jointe' : 'Joindre capture du virement'}</span>
                <input type="file" accept="image/*" onChange={handleProofUpload} className="hidden" />
              </label>
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">Notes opérateur</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <label className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 font-bold text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                checked={transferVerified}
                onChange={(e) => setTransferVerified(e.target.checked)}
                required
                className="mt-0.5"
              />
              <span>Je certifie avoir vérifié l&apos;exécution réelle du transfert sur Wave Business.</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedPayout(null)}
                className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting || !transferVerified}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Validation...' : 'Passer à Effectué'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

// =========================================================================
// 5. LITIGES ET ARBITRAGE ADMIN
// =========================================================================
export const DisputesTab: React.FC<{
  disputes: DisputeItem[];
  isAdmin: boolean;
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}> = ({ disputes, isAdmin, onRefresh, onNotify }) => {
  const [selectedDispute, setSelectedDispute] = useState<DisputeItem | null>(null);
  const [decision, setDecision] = useState<DisputeDecisionType>('REQUEST_INFO');
  const [justification, setJustification] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const openDetail = (d: DisputeItem) => {
    setSelectedDispute(d);
    setDecision('REQUEST_INFO');
    setJustification('');
  };

  const handleDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDispute) return;
    setSubmitting(true);
    try {
      await financeApi.decideDispute(selectedDispute.id, {
        decision,
        justification: justification.trim(),
      });
      onNotify(`Décision enregistrée sur le litige ${selectedDispute.id}.`);
      setSelectedDispute(null);
      onRefresh();
    } catch (err: any) {
      onNotify(err?.response?.data?.message || 'Erreur lors de la décision.', true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200 text-[10px] font-black text-gray-500 uppercase">
              <tr>
                <th className="p-3.5">Litige / Commande</th>
                <th className="p-3.5">Motif</th>
                <th className="p-3.5">Acheteur / Vendeur</th>
                <th className="p-3.5">Montant</th>
                <th className="p-3.5">Statut</th>
                <th className="p-3.5 text-right">Dossier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {disputes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-400">
                    Aucun litige déclaré.
                  </td>
                </tr>
              ) : (
                disputes.map((d) => (
                  <tr key={d.id} className="hover:bg-purple-50/20">
                    <td className="p-3.5">
                      <p className="font-black text-gray-900">Litige {d.id}</p>
                      <p className="font-mono text-purple-700 font-bold">{d.orderNumber}</p>
                    </td>
                    <td className="p-3.5">
                      <p className="font-bold text-gray-900">{d.reasonLabel}</p>
                      <p className="text-[11px] text-gray-500 truncate max-w-[200px]">{d.description}</p>
                    </td>
                    <td className="p-3.5">
                      <p className="font-bold text-gray-800">Ach : {d.buyerName}</p>
                      <p className="text-[11px] text-gray-500">Vend : {d.sellerName}</p>
                    </td>
                    <td className="p-3.5 font-black text-rose-700">{formatFcfa(d.disputedAmount)}</td>
                    <td className="p-3.5">
                      <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black">
                        {d.statusLabel}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(d)}
                        className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold cursor-pointer"
                      >
                        {isAdmin ? 'Examiner & Arbitrer' : 'Consulter'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={Boolean(selectedDispute)}
        onClose={() => !submitting && setSelectedDispute(null)}
        title={selectedDispute ? `Litige ${selectedDispute.id} — Commande ${selectedDispute.orderNumber}` : ''}
        maxWidthClassName="max-w-2xl"
      >
        {selectedDispute && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 space-y-1.5">
              <p className="font-black text-rose-900">{selectedDispute.reasonLabel} — {formatFcfa(selectedDispute.disputedAmount)}</p>
              <p className="text-gray-800">{selectedDispute.description}</p>
              {selectedDispute.proofUrls?.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {selectedDispute.proofUrls.map((u, idx) => (
                    <a key={idx} href={formatImageUrl(u)} target="_blank" rel="noreferrer">
                      <img src={formatImageUrl(u)} alt="Preuve" className="w-16 h-16 rounded-xl object-cover border border-rose-200" />
                    </a>
                  ))}
                </div>
              )}
              {selectedDispute.buyerAdditionalInfo && (
                <div className="mt-2 p-2.5 rounded-xl bg-white border border-rose-100">
                  <span className="font-black block text-gray-900">Complément acheteur :</span>
                  <span>{selectedDispute.buyerAdditionalInfo}</span>
                </div>
              )}
            </div>

            <div>
              <h4 className="font-black text-gray-900 mb-2">Historique des décisions</h4>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {selectedDispute.history.map((h) => (
                  <div key={h.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 flex justify-between gap-2">
                    <div>
                      <p className="font-bold text-gray-900">{h.actionLabel} — {h.actorName}</p>
                      {h.comment && <p className="text-gray-600 mt-0.5">{h.comment}</p>}
                    </div>
                    <span className="text-[10px] text-gray-400 shrink-0">{formatDateTimeFr(h.createdAt)}</span>
                  </div>
                ))}
              </div>
            </div>

            {isAdmin &&
              !['RESOLVED_PAYOUT_AUTHORIZED', 'RESOLVED_REFUND_AUTHORIZED', 'REJECTED'].includes(selectedDispute.status) && (
                <form onSubmit={handleDecision} className="p-4 rounded-2xl bg-purple-50 border border-purple-200 space-y-3">
                  <h4 className="font-black text-purple-950">Décision d&apos;arbitrage Administrateur</h4>
                  <select
                    value={decision}
                    onChange={(e) => setDecision(e.target.value as DisputeDecisionType)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-purple-200 font-bold"
                  >
                    <option value="REQUEST_INFO">Demander des informations supplémentaires</option>
                    <option value="AUTHORIZE_PAYOUT">Autoriser le reversement au vendeur</option>
                    <option value="AUTHORIZE_REFUND">Autoriser un remboursement à l&apos;acheteur</option>
                    <option value="REJECT_CLAIM">Rejeter la réclamation avec justification</option>
                  </select>
                  <textarea
                    required
                    rows={3}
                    value={justification}
                    onChange={(e) => setJustification(e.target.value)}
                    placeholder="Justification obligatoire de la décision..."
                    className="w-full px-3 py-2 rounded-xl bg-white border border-purple-200"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black cursor-pointer"
                    >
                      {submitting ? 'Enregistrement...' : 'Enregistrer la décision'}
                    </button>
                  </div>
                </form>
              )}
          </div>
        )}
      </Modal>
    </div>
  );
};

// =========================================================================
// 6. REMBOURSEMENTS WAVE BUSINESS
// =========================================================================
export const RefundsTab: React.FC<{
  refunds: RefundItem[];
  isAdmin: boolean;
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}> = ({ refunds, isAdmin, onRefresh, onNotify }) => {
  const [selectedRefund, setSelectedRefund] = useState<RefundItem | null>(null);
  const [waveRef, setWaveRef] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [refundVerified, setRefundVerified] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [isAuthorizeModalOpen, setIsAuthorizeModalOpen] = useState(false);
  const [authOrderId, setAuthOrderId] = useState('');
  const [authReason, setAuthReason] = useState('');

  const handlePrepare = async (refundId: number) => {
    try {
      await financeApi.prepareRefund(refundId);
      onNotify('Remboursement préparé pour exécution sur Wave Business.');
      onRefresh();
    } catch (err: any) {
      onNotify(err?.response?.data?.message || 'Erreur lors de la préparation.', true);
    }
  };

  const openComplete = (r: RefundItem) => {
    setSelectedRefund(r);
    setWaveRef('');
    setAmount(String(r.amount));
    setReason(r.reason);
    setProofUrl('');
    setRefundVerified(false);
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRefund) return;
    setSubmitting(true);
    try {
      await financeApi.completeRefund(selectedRefund.id, {
        waveRefundReference: waveRef.trim(),
        amount: Number(amount),
        reason: reason.trim(),
        proofImageUrl: proofUrl || undefined,
        refundVerified,
      });
      onNotify(`Remboursement confirmé pour la commande ${selectedRefund.orderNumber}.`);
      setSelectedRefund(null);
      onRefresh();
    } catch (err: any) {
      onNotify(err?.response?.data?.message || 'Impossible de finaliser le remboursement.', true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAuthorizeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await financeApi.authorizeRefund({
        orderId: Number(authOrderId),
        reason: authReason.trim(),
      });
      setIsAuthorizeModalOpen(false);
      setAuthOrderId('');
      setAuthReason('');
      onNotify('Remboursement autorisé et transmis au Gestionnaire financier.');
      onRefresh();
    } catch (err: any) {
      onNotify(err?.response?.data?.message || "Erreur lors de l'autorisation.", true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {isAdmin && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setIsAuthorizeModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Autoriser un remboursement (Admin)</span>
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200 text-[10px] font-black text-gray-500 uppercase">
              <tr>
                <th className="p-3.5">Commande / Acheteur</th>
                <th className="p-3.5">Montant</th>
                <th className="p-3.5">Motif &amp; Autorisation Admin</th>
                <th className="p-3.5">Statut / Réf. Wave</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {refunds.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-gray-400">
                    Aucun dossier de remboursement.
                  </td>
                </tr>
              ) : (
                refunds.map((r) => (
                  <tr key={r.id} className="hover:bg-purple-50/20">
                    <td className="p-3.5">
                      <p className="font-mono font-black text-gray-900">{r.orderNumber}</p>
                      <p className="font-bold text-gray-800">{r.buyerName}</p>
                      <p className="text-[10px] text-gray-500">{r.buyerPhone}</p>
                    </td>
                    <td className="p-3.5 font-black text-rose-700">{formatFcfa(r.amount)}</td>
                    <td className="p-3.5">
                      <p className="text-gray-800">{r.reason}</p>
                      <p className="text-[10px] text-gray-500 mt-0.5">Autorisé par {r.authorizedByName}</p>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-black ${
                          r.status === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.statusLabel}
                      </span>
                      {r.waveRefundReference && (
                        <p className="font-mono text-[10px] text-purple-800 mt-1">
                          Wave : {r.waveRefundReference} • {r.operatorName}
                        </p>
                      )}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      {r.status === 'AUTHORIZED' && (
                        <button
                          type="button"
                          onClick={() => handlePrepare(r.id)}
                          className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold mr-1.5 cursor-pointer"
                        >
                          Préparer
                        </button>
                      )}
                      {(r.status === 'AUTHORIZED' || r.status === 'PREPARED') && (
                        <button
                          type="button"
                          onClick={() => openComplete(r)}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black cursor-pointer"
                        >
                          Valider Remboursé
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={Boolean(selectedRefund)}
        onClose={() => !submitting && setSelectedRefund(null)}
        title={`Valider remboursement Wave — ${selectedRefund?.orderNumber}`}
        maxWidthClassName="max-w-md"
      >
        {selectedRefund && (
          <form onSubmit={handleCompleteSubmit} className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-gray-800 mb-1">Référence opération Wave *</label>
              <input
                type="text"
                required
                value={waveRef}
                onChange={(e) => setWaveRef(e.target.value)}
                placeholder="Ex. REMB-WAVE-..."
                className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">Montant remboursé (FCFA) *</label>
              <input
                type="number"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">Motif *</label>
              <textarea
                rows={2}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">Justificatif facultatif</label>
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = await uploadApi.uploadFile(f, 'refunds');
                  if (r.data?.data) setProofUrl(r.data.data);
                }}
                className="w-full text-[11px]"
              />
            </div>
            <label className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 font-bold text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                checked={refundVerified}
                onChange={(e) => setRefundVerified(e.target.checked)}
                required
                className="mt-0.5"
              />
              <span>Je confirme avoir vérifié le remboursement réel sur Wave Business.</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedRefund(null)}
                className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting || !refundVerified}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black disabled:opacity-50 cursor-pointer"
              >
                Confirmer Remboursé
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={isAuthorizeModalOpen}
        onClose={() => !submitting && setIsAuthorizeModalOpen(false)}
        title="Autoriser un remboursement (Administrateur)"
        maxWidthClassName="max-w-md"
      >
        <form onSubmit={handleAuthorizeSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-gray-800 mb-1">ID numérique de la commande *</label>
            <input
              type="number"
              required
              value={authOrderId}
              onChange={(e) => setAuthOrderId(e.target.value)}
              placeholder="Ex. 12"
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div>
            <label className="block font-bold text-gray-800 mb-1">Motif de l&apos;autorisation *</label>
            <textarea
              required
              rows={3}
              value={authReason}
              onChange={(e) => setAuthReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsAuthorizeModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 font-bold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black cursor-pointer"
            >
              Autoriser
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// =========================================================================
// 7. JOURNAL FINANCIER IMMUABLE
// =========================================================================
export const JournalTab: React.FC<{
  operations: FinancialOperationItem[];
  query: string;
  setQuery: (q: string) => void;
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}> = ({ operations, query, setQuery, onRefresh, onNotify }) => {
  const [isCorrOpen, setIsCorrOpen] = useState(false);
  const [orderNumber, setOrderNumber] = useState('');
  const [correctsId, setCorrectsId] = useState('');
  const [amount, setAmount] = useState('');
  const [waveReference, setWaveReference] = useState('');
  const [justification, setJustification] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleExport = async () => {
    try {
      const res = await financeApi.exportJournalCsv();
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'journal-financier-revibeflip.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      onNotify("Impossible d'exporter le journal CSV.", true);
    }
  };

  const handleCreateCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await financeApi.createCorrection({
        orderNumber: orderNumber.trim() || undefined,
        correctsOperationId: correctsId ? Number(correctsId) : undefined,
        amount: Number(amount),
        waveReference: waveReference.trim() || undefined,
        justification: justification.trim(),
        description: description.trim() || undefined,
      });
      setIsCorrOpen(false);
      setOrderNumber('');
      setCorrectsId('');
      setAmount('');
      setWaveReference('');
      setJustification('');
      setDescription('');
      onNotify('Opération corrective ajoutée au journal immuable.');
      onRefresh();
    } catch (err: any) {
      onNotify(err?.response?.data?.message || "Erreur lors de l'ajout correctif.", true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="p-3.5 rounded-2xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px]">
          <strong>Journal financier immuable :</strong> aucune écriture ne peut être modifiée ni supprimée définitivement. En cas d&apos;erreur, créez une opération corrective justifiée.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCorrOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Opération corrective</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exporter CSV</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-3 border border-gray-200 flex items-center justify-between gap-3">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filtrer par référence, commande ou référence Wave..."
          className="px-3.5 py-2 rounded-xl bg-gray-50 border border-gray-200 w-full sm:w-96"
        />
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200 text-[10px] font-black text-gray-500 uppercase">
              <tr>
                <th className="p-3.5">Réf. / Date</th>
                <th className="p-3.5">Nature</th>
                <th className="p-3.5">Montant</th>
                <th className="p-3.5">Commande / Acteurs</th>
                <th className="p-3.5">Réf. Wave</th>
                <th className="p-3.5">Opérateur &amp; Détail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {operations.map((op) => (
                <tr key={op.id} className="hover:bg-purple-50/20">
                  <td className="p-3.5">
                    <p className="font-mono font-bold text-gray-900">{op.operationReference}</p>
                    <p className="text-[10px] text-gray-400">{formatDateTimeFr(op.createdAt)}</p>
                  </td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 font-black text-[10px]">
                      {op.operationTypeLabel}
                    </span>
                    <span className="block text-[10px] text-gray-500 mt-0.5">{op.status}</span>
                  </td>
                  <td className="p-3.5 font-black text-gray-900">{formatFcfa(op.amount)}</td>
                  <td className="p-3.5">
                    <p className="font-mono font-bold text-gray-900">{op.orderNumber || '—'}</p>
                    {op.buyerName && <p className="text-[10px] text-gray-500">Ach : {op.buyerName}</p>}
                    {op.sellerName && <p className="text-[10px] text-gray-500">Vend : {op.sellerName}</p>}
                  </td>
                  <td className="p-3.5 font-mono text-[11px] text-purple-800">{op.waveReference || '—'}</td>
                  <td className="p-3.5 max-w-xs">
                    <p className="font-bold text-gray-800">{op.actorName}</p>
                    {op.description && <p className="text-[11px] text-gray-600">{op.description}</p>}
                    {op.justification && (
                      <p className="text-[10px] text-amber-800 font-bold mt-0.5">
                        Justification : {op.justification}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isCorrOpen}
        onClose={() => !submitting && setIsCorrOpen(false)}
        title="Nouvelle opération corrective immuable"
        maxWidthClassName="max-w-md"
      >
        <form onSubmit={handleCreateCorrection} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-800 mb-1">Réf. Commande</label>
              <input
                type="text"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="RF-2026-..."
                className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">ID écriture corrigée</label>
              <input
                type="number"
                value={correctsId}
                onChange={(e) => setCorrectsId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-800 mb-1">Montant correctif (FCFA) *</label>
              <input
                type="number"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-800 mb-1">Référence Wave associée</label>
              <input
                type="text"
                value={waveReference}
                onChange={(e) => setWaveReference(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block font-bold text-gray-800 mb-1">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div>
            <label className="block font-bold text-gray-800 mb-1">Justification écrite obligatoire *</label>
            <textarea
              required
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Expliquez la régularisation comptable..."
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsCorrOpen(false)}
              className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 font-bold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black cursor-pointer"
            >
              Enregistrer la correction
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// =========================================================================
// 8. RAPPROCHEMENT WAVE BUSINESS
// =========================================================================
export const ReconciliationTab: React.FC<{
  batches: ReconciliationBatchItem[];
  anomalies: ReconciliationAnomalyItem[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}> = ({ batches, anomalies, onRefresh, onNotify }) => {
  const [lines, setLines] = useState<WaveStatementLineInput[]>([
    { direction: 'INBOUND_PAYMENT', waveReference: '', amount: 0, counterpartyPhone: '', orderNumberHint: '' },
  ]);
  const [csvText, setCsvText] = useState('');
  const [waveBalance, setWaveBalance] = useState('');
  const [notes, setNotes] = useState('');
  const [running, setRunning] = useState(false);

  const [resolvingAnomaly, setResolvingAnomaly] = useState<ReconciliationAnomalyItem | null>(null);
  const [resStatus, setResStatus] = useState<'RESOLVED' | 'IGNORED'>('RESOLVED');
  const [resNotes, setResNotes] = useState('');

  const addLine = () =>
    setLines((prev) => [
      ...prev,
      { direction: 'INBOUND_PAYMENT', waveReference: '', amount: 0, counterpartyPhone: '', orderNumberHint: '' },
    ]);

  const parseCsvInput = () => {
    const parsed: WaveStatementLineInput[] = [];
    for (const rawLine of csvText.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.toLowerCase().startsWith('sens;') || line.toLowerCase().startsWith('direction;')) continue;
      const parts = line.split(/[;,]/).map((s) => s.trim());
      if (parts.length >= 3) {
        const dirRaw = parts[0].toUpperCase();
        const direction: WaveStatementLineInput['direction'] = dirRaw.includes('OUT') || dirRaw.includes('REVERSE')
          ? 'OUTBOUND_PAYOUT'
          : 'INBOUND_PAYMENT';
        const waveReference = parts[1];
        const amount = Number(parts[2]);
        if (waveReference && Number.isFinite(amount) && amount > 0) {
          parsed.push({
            direction,
            waveReference,
            amount,
            counterpartyPhone: parts[3] || undefined,
            orderNumberHint: parts[4] || undefined,
          });
        }
      }
    }
    if (parsed.length === 0) {
      onNotify('Aucune ligne CSV valide détectée (format : INBOUND_PAYMENT;REF_WAVE;MONTANT;TEL;REF_COMMANDE).', true);
      return;
    }
    setLines(parsed);
    onNotify(`${parsed.length} ligne(s) importée(s) depuis votre relevé.`);
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    const validLines = lines.filter((l) => l.waveReference.trim() && Number(l.amount) > 0);
    if (validLines.length === 0) {
      onNotify('Ajoutez au moins une opération Wave avec référence et montant positif.', true);
      return;
    }
    setRunning(true);
    try {
      const res = await financeApi.runReconciliation({
        waveReportedBalance: waveBalance ? Number(waveBalance) : undefined,
        notes: notes.trim() || undefined,
        lines: validLines,
      });
      const b = res.data?.data;
      onNotify(`Rapprochement terminé : ${b?.matchedCount || 0} concordante(s), ${b?.anomalyCount || 0} anomalie(s).`);
      onRefresh();
    } catch (err: any) {
      onNotify(err?.response?.data?.message || 'Erreur lors du rapprochement Wave.', true);
    } finally {
      setRunning(false);
    }
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingAnomaly) return;
    try {
      await financeApi.resolveAnomaly(resolvingAnomaly.id, {
        status: resStatus,
        resolutionNotes: resNotes.trim(),
      });
      onNotify('Anomalie mise à jour.');
      setResolvingAnomaly(null);
      onRefresh();
    } catch (err: any) {
      onNotify(err?.response?.data?.message || 'Erreur lors de la résolution.', true);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <form onSubmit={handleRun} className="bg-white rounded-2xl p-5 border border-gray-200 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-gray-900 flex items-center gap-2">
              <FileSearch className="w-4 h-4 text-purple-700" />
              <span>Nouveau rapprochement avec le relevé Wave Business</span>
            </h3>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Comparez les opérations réelles de votre compte Wave Business aux écritures RevibeFlip pour détecter les 6 catégories d&apos;écarts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-purple-700" />
            <input
              type="number"
              value={waveBalance}
              onChange={(e) => setWaveBalance(e.target.value)}
              placeholder="Solde Wave réel (FCFA)"
              className="px-3 py-1.5 rounded-xl border border-gray-200 w-44 font-bold"
            />
          </div>
        </div>

        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
          <label className="block font-bold text-gray-700">
            Import rapide CSV Wave Business (format : <span className="font-mono">INBOUND_PAYMENT;REF_WAVE;MONTANT;TEL;RF-COMMANDE</span>)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <textarea
              rows={2}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="INBOUND_PAYMENT;TWAVE9001;25000;+221771112233;RF-2026-10001"
              className="flex-1 px-3 py-2 rounded-xl bg-white border border-gray-200 font-mono text-[11px]"
            />
            <button
              type="button"
              onClick={parseCsvInput}
              className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold shrink-0 cursor-pointer"
            >
              Charger ces lignes
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {lines.map((line, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center">
              <select
                value={line.direction}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].direction = e.target.value as WaveStatementLineInput['direction'];
                  setLines(next);
                }}
                className="px-2.5 py-2 rounded-xl border border-gray-200 font-bold"
              >
                <option value="INBOUND_PAYMENT">Encaissement acheteur</option>
                <option value="OUTBOUND_PAYOUT">Reversement vendeur</option>
              </select>
              <input
                type="text"
                value={line.waveReference}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].waveReference = e.target.value;
                  setLines(next);
                }}
                placeholder="Réf. Wave *"
                className="px-2.5 py-2 rounded-xl border border-gray-200 font-mono"
              />
              <input
                type="number"
                value={line.amount || ''}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].amount = Number(e.target.value);
                  setLines(next);
                }}
                placeholder="Montant FCFA *"
                className="px-2.5 py-2 rounded-xl border border-gray-200 font-bold"
              />
              <input
                type="text"
                value={line.orderNumberHint || ''}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].orderNumberHint = e.target.value;
                  setLines(next);
                }}
                placeholder="Commande (RF-...)"
                className="px-2.5 py-2 rounded-xl border border-gray-200 font-mono"
              />
              <input
                type="text"
                value={line.counterpartyPhone || ''}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].counterpartyPhone = e.target.value;
                  setLines(next);
                }}
                placeholder="Téléphone Wave"
                className="px-2.5 py-2 rounded-xl border border-gray-200"
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={addLine}
            className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter une ligne Wave</span>
          </button>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Note de lot..."
              className="px-3 py-2 rounded-xl border border-gray-200"
            />
            <button
              type="submit"
              disabled={running}
              className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black cursor-pointer"
            >
              {running ? 'Analyse...' : 'Lancer le rapprochement'}
            </button>
          </div>
        </div>
      </form>

      {/* Rapport anomalies */}
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
        <div className="p-4 border-b border-gray-200 flex items-center justify-between">
          <h4 className="font-black text-gray-900">Anomalies de rapprochement à traiter ({anomalies.filter((a) => a.status === 'OPEN').length} ouvertes)</h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200 text-[10px] font-black text-gray-500 uppercase">
              <tr>
                <th className="p-3.5">Type d&apos;anomalie</th>
                <th className="p-3.5">Commande / Réf. Wave</th>
                <th className="p-3.5">Attendu / Wave / Écart</th>
                <th className="p-3.5">Description</th>
                <th className="p-3.5">Statut</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {anomalies.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-400">
                    Aucune anomalie détectée.
                  </td>
                </tr>
              ) : (
                anomalies.map((a) => (
                  <tr key={a.id} className="hover:bg-purple-50/20">
                    <td className="p-3.5 font-bold text-rose-800 max-w-[200px]">{a.anomalyTypeLabel}</td>
                    <td className="p-3.5">
                      <p className="font-mono font-bold text-gray-900">{a.orderNumber || '—'}</p>
                      <p className="font-mono text-[10px] text-purple-800">{a.waveReference || '—'}</p>
                    </td>
                    <td className="p-3.5">
                      <p className="text-[11px]">App : {formatFcfa(a.expectedAmount)}</p>
                      <p className="text-[11px]">Wave : {formatFcfa(a.waveAmount)}</p>
                      <p className="font-black text-rose-700">Écart : {formatFcfa(a.amountGap)}</p>
                    </td>
                    <td className="p-3.5 max-w-xs text-gray-700">{a.description}</td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          a.status === 'OPEN'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {a.status}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      {a.status === 'OPEN' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setResolvingAnomaly(a);
                            setResStatus('RESOLVED');
                            setResNotes('');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold cursor-pointer"
                        >
                          Traiter
                        </button>
                      ) : (
                        <span className="text-[10px] text-gray-500">{a.resolvedByName}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Lots récents */}
      {batches.length > 0 && (
        <div className="bg-white rounded-2xl p-4 border border-gray-200 space-y-2">
          <h4 className="font-black text-gray-900">Derniers lots de rapprochement</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {batches.slice(0, 6).map((b) => (
              <div key={b.id} className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                <div className="flex justify-between font-bold">
                  <span className="font-mono text-gray-900">{b.batchReference}</span>
                  <span className="text-[10px] text-gray-500">{formatDateTimeFr(b.createdAt)}</span>
                </div>
                <p className="text-[11px] text-gray-700">
                  {b.totalWaveLines} ligne(s) • <strong className="text-emerald-700">{b.matchedCount} OK</strong> •{' '}
                  <strong className="text-rose-700">{b.anomalyCount} anomalie(s)</strong>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(resolvingAnomaly)}
        onClose={() => setResolvingAnomaly(null)}
        title={`Traiter l'anomalie ${resolvingAnomaly?.id}`}
        maxWidthClassName="max-w-md"
      >
        <form onSubmit={handleResolveSubmit} className="space-y-3 text-xs">
          <select
            value={resStatus}
            onChange={(e) => setResStatus(e.target.value as 'RESOLVED' | 'IGNORED')}
            className="w-full px-3 py-2 rounded-xl border border-gray-200 font-bold"
          >
            <option value="RESOLVED">Marquer comme Résolue</option>
            <option value="IGNORED">Écart justifié / Ignorer</option>
          </select>
          <textarea
            required
            rows={3}
            value={resNotes}
            onChange={(e) => setResNotes(e.target.value)}
            placeholder="Expliquez l'action corrective réalisée..."
            className="w-full px-3 py-2 rounded-xl border border-gray-200"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResolvingAnomaly(null)}
              className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 font-bold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Enregistrer</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
