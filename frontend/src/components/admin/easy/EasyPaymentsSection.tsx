import React, { useState } from 'react';
import { CreditCard, ShieldCheck, Search, Percent } from 'lucide-react';
import { AdminPayment, AdminDashboard } from '../../../types';
import { InfoHoverButton } from './InfoHoverButton';

interface EasyPaymentsSectionProps {
  payments: AdminPayment[];
  dashboard: AdminDashboard | null;
  formatPrice: (amount?: number | null) => string;
  formatDate: (dateStr?: string) => string;
}

export const EasyPaymentsSection: React.FC<EasyPaymentsSectionProps> = ({
  payments,
  dashboard,
  formatPrice,
  formatDate,
}) => {
  const [filterMethod, setFilterMethod] = useState<'ALL' | 'WAVE' | 'ORANGE_MONEY' | 'FREE_MONEY'>('ALL');
  const [search, setSearch] = useState('');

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
    <div className="space-y-5 animate-fadeIn">
      {/* 1. EN-TÊTE COMPACT */}
      <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg sm:text-xl font-black text-gray-900">
            Argent &amp; Séquestre
          </h2>
          <InfoHoverButton
            align="left"
            title="Comment fonctionne le séquestre ?"
            text="Quand un acheteur paie par Mobile Money, la plateforme conserve les fonds en sécurité. Dès que la réception du colis est confirmée, l'argent est versé au vendeur."
          />
        </div>
      </div>

      {/* 2. LES 3 BLOCS FINANCIERS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs">
          <div className="flex items-start justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <InfoHoverButton
              align="left"
              title="Argent protégé"
              text="Fonds des commandes en cours d'expédition ou en attente de validation acheteur."
            />
          </div>
          <div className="text-2xl font-black text-emerald-600">
            {formatPrice(dashboard?.escrowLockedFunds?.value)}
          </div>
          <div className="text-xs font-bold text-gray-700 mt-1">Argent actuellement protégé</div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs">
          <div className="flex items-start justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
              <Percent className="w-5 h-5" />
            </div>
            <InfoHoverButton
              align="right"
              title="Gains ReVibe FliP"
              text="Commissions (20%) et frais de validation (1%) prélevés sur les ventes terminées."
            />
          </div>
          <div className="text-2xl font-black text-purple-700">
            {formatPrice(dashboard?.totalCommissions)}
          </div>
          <div className="text-xs font-bold text-gray-700 mt-1">Gains du site ReVibe FliP</div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs">
          <div className="flex items-start justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
              <CreditCard className="w-5 h-5" />
            </div>
            <InfoHoverButton
              align="right"
              title="Total des transactions"
              text="Somme globale des achats réglés par Mobile Money sur la période."
            />
          </div>
          <div className="text-2xl font-black text-blue-700">
            {formatPrice(dashboard?.totalTransactionsAmount)}
          </div>
          <div className="text-xs font-bold text-gray-700 mt-1">Total des transactions</div>
        </div>
      </div>

      {/* 3. TABLEAU DES TRANSACTIONS */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-gray-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-black text-gray-900">Détail des paiements</h3>

            <div className="flex flex-wrap items-center gap-1.5 bg-gray-100 p-1 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setFilterMethod('ALL')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  filterMethod === 'ALL' ? 'bg-white text-purple-700 shadow-xs' : 'text-gray-600'
                }`}
              >
                Tous
              </button>
              <button
                type="button"
                onClick={() => setFilterMethod('WAVE')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  filterMethod === 'WAVE' ? 'bg-white text-blue-700 shadow-xs' : 'text-gray-600'
                }`}
              >
                Wave
              </button>
              <button
                type="button"
                onClick={() => setFilterMethod('ORANGE_MONEY')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  filterMethod === 'ORANGE_MONEY' ? 'bg-white text-orange-700 shadow-xs' : 'text-gray-600'
                }`}
              >
                Orange Money
              </button>
              <button
                type="button"
                onClick={() => setFilterMethod('FREE_MONEY')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  filterMethod === 'FREE_MONEY' ? 'bg-white text-rose-700 shadow-xs' : 'text-gray-600'
                }`}
              >
                Free Money
              </button>
            </div>
          </div>

          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par commande ou téléphone..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-600"
            />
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
    </div>
  );
};
