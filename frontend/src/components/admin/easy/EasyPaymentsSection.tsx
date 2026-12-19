import React, { useState } from 'react';
import {
  CreditCard,
  ShieldCheck,
  Search,
  Percent,
  ArrowUpRight,
  History,
  SlidersHorizontal,
  ArrowLeft,
} from 'lucide-react';
import { AdminPayment, AdminDashboard, FinanceDashboard, SellerPayoutItem } from '../../../types';
import { InfoHoverButton } from './InfoHoverButton';
import { PayoutsTab } from '../../finance/FinanceTabPanels';
import { AdminAdvancedAccountingSection } from './AdminAdvancedAccountingSection';

interface EasyPaymentsSectionProps {
  payments: AdminPayment[];
  dashboard: AdminDashboard | null;
  financeDashboard?: FinanceDashboard | null;
  payouts?: SellerPayoutItem[];
  isAdmin?: boolean;
  onRefreshFinance?: () => void;
  onNotify?: (msg: string, isError?: boolean) => void;
  formatPrice: (amount?: number | null) => string;
  formatDate: (dateStr?: string) => string;
}

export const EasyPaymentsSection: React.FC<EasyPaymentsSectionProps> = ({
  payments,
  dashboard,
  financeDashboard,
  payouts = [],
  isAdmin = true,
  onRefreshFinance,
  onNotify,
  formatPrice,
  formatDate,
}) => {
  const [subView, setSubView] = useState<'payouts' | 'history' | 'accounting'>('payouts');
  const [filterMethod, setFilterMethod] = useState<'ALL' | 'WAVE' | 'ORANGE_MONEY' | 'FREE_MONEY'>('ALL');
  const [search, setSearch] = useState('');

  const advancedAccountingAlerts =
    (financeDashboard?.openDisputesCount || 0) +
    (financeDashboard?.pendingRefundsCount || 0) +
    (financeDashboard?.openReconciliationAnomaliesCount || 0);

  const pendingPayoutsCount =
    financeDashboard?.pendingPayoutsCount ??
    payouts.filter(
      (p) => !p.blockedByDispute && (p.status === 'PENDING' || p.status === 'MANUAL_REQUIRED')
    ).length;

  const filteredPayments = payments.filter((p) => {
    const matchesMethod = filterMethod === 'ALL' || p.paymentMethod === filterMethod;
    const matchesSearch =
      search.trim() === '' ||
      (p.transactionReference && p.transactionReference.toLowerCase().includes(search.toLowerCase())) ||
      (p.orderNumber && p.orderNumber.toLowerCase().includes(search.toLowerCase())) ||
      (p.payerPhoneNumber && p.payerPhoneNumber.includes(search));

    return matchesMethod && matchesSearch;
  });

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* 1. EN-TÊTE INLINE + 4 BLOCS FINANCIERS COMPACTS */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base sm:text-lg font-black text-gray-900">
            Argent, Séquestre &amp; Paiement Vendeurs
          </h2>
          <InfoHoverButton
            align="left"
            title="Comment fonctionne le séquestre et le paiement vendeur ?"
            text="Quand un acheteur paie via Wave, la plateforme conserve les fonds en sécurité. Dès que le colis est confirmé reçu, le vendeur apparaît dans « Vendeurs à payer » : copiez son numéro et son montant net, payez-le sur Wave puis cliquez sur « Marquer payé »."
          />
        </div>

        <div className="flex items-center gap-1.5 bg-white p-1 rounded-2xl border border-gray-200 shadow-2xs text-xs">
          <button
            type="button"
            onClick={() => setSubView('payouts')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-black cursor-pointer transition-all ${
              subView === 'payouts'
                ? 'bg-purple-700 text-white shadow-xs'
                : 'text-gray-700 hover:bg-gray-100'
            }`}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Vendeurs à payer</span>
            {pendingPayoutsCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  subView === 'payouts' ? 'bg-white text-purple-700' : 'bg-rose-600 text-white'
                }`}
              >
                {pendingPayoutsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubView('history')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-bold cursor-pointer transition-all ${
              subView === 'history'
                ? 'bg-purple-700 text-white shadow-xs'
                : 'text-gray-700 hover:bg-gray-100'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Historique &amp; Séquestre</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          onClick={() => setSubView('payouts')}
          className="bg-white rounded-2xl px-4 py-3 border border-purple-200 shadow-xs flex items-center justify-between gap-3 cursor-pointer hover:shadow-md transition-shadow"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-lg sm:text-xl font-black text-purple-700 leading-tight truncate">
                {formatPrice(financeDashboard?.dueToSellersAmount ?? 0)}
              </div>
              <div className="text-[11px] font-bold text-gray-600 truncate">
                Dû aux vendeurs ({pendingPayoutsCount})
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl px-4 py-3 border border-gray-200/80 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-lg sm:text-xl font-black text-emerald-600 leading-tight truncate">
                {formatPrice(dashboard?.escrowLockedFunds?.value)}
              </div>
              <div className="text-[11px] font-bold text-gray-600 truncate">Argent protégé</div>
            </div>
          </div>
          <InfoHoverButton
            align="left"
            title="Argent protégé"
            text="Fonds des commandes en cours d'expédition ou en attente de validation acheteur."
          />
        </div>

        <div className="bg-white rounded-2xl px-4 py-3 border border-gray-200/80 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
              <Percent className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-lg sm:text-xl font-black text-purple-700 leading-tight truncate">
                {formatPrice(dashboard?.totalCommissions)}
              </div>
              <div className="text-[11px] font-bold text-gray-600 truncate">Gains ReVibe FliP</div>
            </div>
          </div>
          <InfoHoverButton
            align="right"
            title="Gains ReVibe FliP"
            text="Commissions (20%) et frais de validation (1%) prélevés sur les ventes terminées."
          />
        </div>

        <div className="bg-white rounded-2xl px-4 py-3 border border-gray-200/80 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-lg sm:text-xl font-black text-blue-700 leading-tight truncate">
                {formatPrice(dashboard?.totalTransactionsAmount)}
              </div>
              <div className="text-[11px] font-bold text-gray-600 truncate">Total transactions</div>
            </div>
          </div>
          <InfoHoverButton
            align="right"
            title="Total des transactions"
            text="Somme globale des achats réglés par Mobile Money sur la période."
          />
        </div>
      </div>

      {/* 2. VUE VENDEURS À PAYER (BOUTONS 1 CLIC) */}
      {subView === 'payouts' && (
        <PayoutsTab
          payouts={payouts}
          onRefresh={() => onRefreshFinance?.()}
          onNotify={(msg, isError) => onNotify?.(msg, isError)}
        />
      )}

      {/* 3. TABLEAU HISTORIQUE DES TRANSACTIONS & SÉQUESTRE */}
      {subView === 'history' && (
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2.5">
          <h3 className="text-sm font-black text-gray-900 shrink-0">Détail des paiements</h3>

          <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
            <div className="relative w-full sm:w-80 lg:w-96">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher par commande, référence ou téléphone..."
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-gray-100 p-0.5 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setFilterMethod('ALL')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  filterMethod === 'ALL' ? 'bg-white text-purple-700 shadow-xs' : 'text-gray-600'
                }`}
              >
                Tous
              </button>
              <button
                type="button"
                onClick={() => setFilterMethod('WAVE')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  filterMethod === 'WAVE' ? 'bg-white text-blue-700 shadow-xs' : 'text-gray-600'
                }`}
              >
                Wave
              </button>
              <button
                type="button"
                onClick={() => setFilterMethod('ORANGE_MONEY')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  filterMethod === 'ORANGE_MONEY' ? 'bg-white text-orange-700 shadow-xs' : 'text-gray-600'
                }`}
              >
                Orange Money
              </button>
              <button
                type="button"
                onClick={() => setFilterMethod('FREE_MONEY')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  filterMethod === 'FREE_MONEY' ? 'bg-white text-rose-700 shadow-xs' : 'text-gray-600'
                }`}
              >
                Free Money
              </button>
            </div>
          </div>
        </div>

        {filteredPayments.length === 0 ? (
          <div className="text-center py-8 text-gray-400 text-xs">
            Aucun paiement correspondant trouvé.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Commande / Réf</th>
                  <th className="px-4 py-3">Moyen</th>
                  <th className="px-4 py-3">Payeur &amp; Date</th>
                  <th className="px-4 py-3">Montant</th>
                  <th className="px-4 py-3">Séquestre</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredPayments.map((p) => {
                  const isLocked = p.escrowStatus === 'LOCKED';
                  const isReleased = p.escrowStatus === 'RELEASED_TO_SELLER';
                  const isRefunded = p.escrowStatus === 'REFUNDED_TO_BUYER';

                  let badgeBg = 'bg-gray-100 text-gray-700';
                  let badgeText = 'En attente';

                  if (isLocked) {
                    badgeBg = 'bg-amber-100 text-amber-800';
                    badgeText = 'Protégé (Bloqué)';
                  } else if (isReleased) {
                    badgeBg = 'bg-emerald-100 text-emerald-800';
                    badgeText = 'Versé au vendeur';
                  } else if (isRefunded) {
                    badgeBg = 'bg-rose-100 text-rose-800';
                    badgeText = 'Remboursé';
                  }

                  return (
                    <tr key={p.id} className="hover:bg-gray-50/80 transition-colors">
                      <td className="px-4 py-3 font-black text-gray-900 whitespace-nowrap">
                        {p.orderNumber || p.transactionReference}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700">
                          {p.paymentMethod === 'WAVE'
                            ? 'Wave'
                            : p.paymentMethod === 'FREE_MONEY'
                            ? 'Free Money'
                            : 'Orange Money'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                        <div className="font-semibold text-gray-800">{p.payerPhoneNumber || 'Client'}</div>
                        <div className="text-[11px] text-gray-400">{formatDate(p.createdAt)}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-black text-gray-900">{formatPrice(p.totalAmount)}</div>
                        <div className="text-[11px] text-gray-400">
                          Vendeur : {formatPrice(p.sellerPayout)}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${badgeBg}`}>
                          {badgeText}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}
      {/* 4. COMPTABILITÉ AVANCÉE (OUVERTE VIA LE BOUTON FLOTTANT EN BAS À DROITE) */}
      {subView === 'accounting' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setSubView('payouts')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-100 border border-gray-200 text-xs font-bold text-gray-700 cursor-pointer shadow-2xs transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Retour à Vendeurs à payer</span>
          </button>
          <AdminAdvancedAccountingSection
            isAdmin={isAdmin}
            financeDashboard={financeDashboard ?? null}
            onRefreshSummary={() => onRefreshFinance?.()}
            onNotify={(msg, isError) => onNotify?.(msg, isError)}
          />
        </div>
      )}

      {/* BOUTON / ICÔNE FLOTTANT EN BAS À DROITE POUR COMPTABILITÉ AVANCÉE */}
      {isAdmin && (
        <button
          type="button"
          onClick={() => setSubView((prev) => (prev === 'accounting' ? 'payouts' : 'accounting'))}
          aria-label={
            subView === 'accounting'
              ? 'Fermer la comptabilité avancée'
              : 'Ouvrir la comptabilité avancée'
          }
          title={
            subView === 'accounting'
              ? 'Revenir à Argent & Séquestre'
              : 'Comptabilité avancée (commissions, litiges, remboursements, journal, rapprochement Wave)'
          }
          className={`group fixed bottom-6 right-6 z-40 h-12 px-3.5 rounded-full shadow-xl border flex items-center gap-0 hover:gap-2 transition-all duration-200 cursor-pointer ${
            subView === 'accounting'
              ? 'bg-purple-700 hover:bg-purple-800 text-white border-purple-600'
              : 'bg-cyan-800 hover:bg-cyan-900 text-white border-cyan-700'
          }`}
        >
          <span className="relative flex items-center justify-center shrink-0">
            {subView === 'accounting' ? (
              <ArrowLeft className="w-5 h-5" />
            ) : (
              <SlidersHorizontal className="w-5 h-5" />
            )}
            {subView !== 'accounting' && advancedAccountingAlerts > 0 && (
              <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-sm">
                {advancedAccountingAlerts}
              </span>
            )}
          </span>
          <span className="max-w-0 overflow-hidden whitespace-nowrap group-hover:max-w-[180px] transition-all duration-200 text-xs font-black">
            {subView === 'accounting' ? 'Retour Argent' : 'Comptabilité avancée'}
          </span>
        </button>
      )}
    </div>
  );
};
