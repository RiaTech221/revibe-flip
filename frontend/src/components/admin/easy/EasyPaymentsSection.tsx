import React, { useState } from 'react';
import { SlidersHorizontal, ArrowLeft } from 'lucide-react';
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
  financeDashboard,
  payouts = [],
  isAdmin = true,
  onRefreshFinance,
  onNotify,
}) => {
  const [showAccounting, setShowAccounting] = useState(false);

  const advancedAccountingAlerts =
    (financeDashboard?.openDisputesCount || 0) +
    (financeDashboard?.pendingRefundsCount || 0) +
    (financeDashboard?.openReconciliationAnomaliesCount || 0);

  return (
    <div className="space-y-4 animate-fadeIn">
      {showAccounting ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setShowAccounting(false)}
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
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-gray-900">
                Argent &amp; Paiement des Vendeurs
              </h2>
              <InfoHoverButton
                align="left"
                title="Paiement des vendeurs après réception"
                text="Dès qu'un acheteur confirme la réception de son colis, le vendeur apparaît ici avec son numéro Wave et le montant net à lui envoyer (après déduction de la commission). Copiez, payez sur Wave puis cliquez sur « Marquer payé »."
              />
            </div>
          </div>

          <PayoutsTab
            payouts={payouts}
            onRefresh={() => onRefreshFinance?.()}
            onNotify={(msg, isError) => onNotify?.(msg, isError)}
          />

          {/* Icône flottante en bas à droite pour ouvrir la Comptabilité avancée */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAccounting(true)}
              aria-label="Ouvrir la comptabilité avancée"
              title="Comptabilité avancée (commissions, litiges financiers, remboursements, journal, rapprochement Wave)"
              className="group fixed bottom-20 right-4 sm:bottom-6 sm:right-6 z-40 h-12 px-3.5 rounded-full shadow-xl border flex items-center gap-2 sm:gap-0 sm:hover:gap-2 transition-all duration-200 cursor-pointer bg-purple-700 hover:bg-purple-800 text-white border-purple-600"
            >
              <span className="relative flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-5 h-5" />
                {advancedAccountingAlerts > 0 && (
                  <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-sm">
                    {advancedAccountingAlerts}
                  </span>
                )}
              </span>
              <span className="text-xs font-black sm:hidden">Compta</span>
              <span className="hidden sm:inline max-w-0 overflow-hidden whitespace-nowrap group-hover:max-w-[180px] transition-all duration-200 text-xs font-black">
                Comptabilité avancée
              </span>
            </button>
          )}
        </>
      )}
    </div>
  );
};
