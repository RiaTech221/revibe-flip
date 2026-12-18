/**
 * Composant Suivi de Commande : OrderEscrowCard
 * 
 * Affiche une section spécifique du suivi de commande, séquestre ou avis (OrderEscrowCard).
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, CheckCircle2, Lock, Clock, XCircle, RefreshCw, AlertTriangle } from 'lucide-react';
import { Order, PaymentMethod } from '../../types';

interface OrderEscrowCardProps {
  order: Order;
  isBuyer: boolean;
  onConfirmReceipt: () => void;
  confirmingReceipt: boolean;
  onOpenReviewModal: () => void;
  onOpenDisputeModal?: () => void;
  onRetryPayment?: (method: PaymentMethod) => void;
  onVerifyPayment?: () => void;
  onCancelOrder?: () => void;
  paymentActionLoading?: boolean;
  hasOpenDispute?: boolean;
}

export const OrderEscrowCard: React.FC<OrderEscrowCardProps> = ({
  order,
  isBuyer,
  onConfirmReceipt,
  confirmingReceipt,
  onOpenReviewModal,
  onOpenDisputeModal,
  onRetryPayment,
  onVerifyPayment,
  onCancelOrder,
  paymentActionLoading = false,
  hasOpenDispute = false,
}) => {
  const isPendingPayment =
    order.status === 'PENDING_PAYMENT' || order.status === 'AWAITING_PAYMENT';
  const isCancelled = order.status === 'CANCELLED' || order.status === 'EXPIRED';
  const isDisputed = order.status === 'DISPUTED' || hasOpenDispute;
  const isCompleted =
    order.status === 'COMPLETED' || order.payment?.escrowStatus === 'RELEASED_TO_SELLER';
  const isEscrowLocked =
    !isPendingPayment &&
    !isCancelled &&
    !isCompleted &&
    (order.status === 'PAID_ESCROW_LOCKED' ||
      order.status === 'SHIPPED' ||
      order.status === 'DELIVERED' ||
      order.status === 'DISPUTED' ||
      order.payment?.escrowStatus === 'LOCKED');
  const canConfirmReceipt =
    isBuyer &&
    !isCompleted &&
    !isDisputed &&
    (order.status === 'DELIVERED' ||
      order.deliveryStatus === 'DELIVERED' ||
      (order.deliveryMode === 'DIRECT_HANDOVER' && order.status === 'PAID_ESCROW_LOCKED'));
  const canOpenDispute =
    isBuyer &&
    !isDisputed &&
    !isPendingPayment &&
    !isCancelled &&
    !isCompleted &&
    Boolean(onOpenDisputeModal);

  const payStatus = order.payment?.status;

  if (isCancelled) {
    return (
      <div className="rounded-3xl p-6 border bg-rose-50/60 border-rose-200 text-rose-950 transition-all">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <XCircle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-black">
                {order.status === 'EXPIRED' ? 'Commande expirée' : 'Commande annulée — Paiement non abouti'}
              </h4>
              <p className="text-xs text-rose-800 mt-1 max-w-xl">
                Aucun fonds n'est bloqué en séquestre. L'annonce a été automatiquement remise en vente (statut ACTIVE).
              </p>
            </div>
          </div>
          {order.productId && (
            <Link
              to={`/product/${order.productId}`}
              className="px-5 py-3 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-black text-xs shrink-0 text-center transition-all"
            >
              Revoir l'annonce
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (isDisputed) {
    return (
      <div className="rounded-3xl p-6 border bg-rose-50 border-rose-200 text-rose-950 transition-all">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-black">Litige ouvert — Reversement au vendeur bloqué</h4>
            <p className="text-xs text-rose-900 mt-1 max-w-2xl">
              Un litige est actuellement en cours d&apos;analyse par l&apos;administration et le gestionnaire financier.
              Aucun reversement ne peut être déclenché tant qu&apos;une décision définitive n&apos;est pas rendue.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (isPendingPayment) {
    const isPendingVerification = payStatus === 'PENDING_VERIFICATION';
    const isFundsVerified = payStatus === 'FUNDS_VERIFIED';
    const isInfoRequested = payStatus === 'INFO_REQUESTED';
    const isRejected = payStatus === 'REJECTED';

    return (
      <div className={`rounded-3xl p-6 border transition-all space-y-4 ${
        isRejected
          ? 'bg-rose-50/70 border-rose-200 text-rose-950'
          : isFundsVerified
          ? 'bg-cyan-50/70 border-cyan-200 text-cyan-950'
          : 'bg-amber-50/70 border-amber-200 text-amber-950'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className={`w-10 h-10 rounded-2xl text-white flex items-center justify-center shrink-0 ${
              isRejected ? 'bg-rose-600' : isFundsVerified ? 'bg-cyan-700' : 'bg-amber-600'
            }`}>
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-black">
                {isFundsVerified
                  ? 'Fonds Wave vérifiés — Validation finale en cours'
                  : isPendingVerification
                  ? 'Paiement Wave en attente de vérification'
                  : isInfoRequested
                  ? 'Informations complémentaires demandées sur le paiement'
                  : isRejected
                  ? 'Paiement Wave non validé — Soumission requise'
                  : 'En attente de règlement Wave Business'}
              </h4>
              <p className="text-xs mt-1 max-w-xl">
                {isFundsVerified
                  ? `Référence : ${order.payment?.waveTransactionReference || '—'}. Les fonds ont été constatés sur Wave Business ; le gestionnaire finalise l'activation de la commande.`
                  : isPendingVerification
                  ? `Référence soumise : ${order.payment?.waveTransactionReference || '—'}. Le gestionnaire financier vérifie la réception sur Wave Business.`
                  : isInfoRequested
                  ? (order.payment?.infoRequestMessage || 'Le gestionnaire financier demande une précision ou un justificatif complémentaire.')
                  : isRejected
                  ? (order.payment?.rejectionReason || 'La référence soumise n’a pas pu être confirmée. Veuillez soumettre une référence valide.')
                  : 'Effectuez le transfert sur notre compte Wave Business marchand avec la référence commande puis soumettez votre ID de transaction Wave.'}
              </p>
            </div>
          </div>
          {isBuyer && onVerifyPayment && (
            <button
              type="button"
              onClick={onVerifyPayment}
              disabled={paymentActionLoading}
              className="px-4 py-2.5 rounded-2xl bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 font-bold text-xs shrink-0 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${paymentActionLoading ? 'animate-spin' : ''}`} />
              <span>Actualiser le statut</span>
            </button>
          )}
        </div>

        {isBuyer && onCancelOrder && !isPendingVerification && !isFundsVerified && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onCancelOrder}
              disabled={paymentActionLoading}
              className="px-4 py-2 rounded-2xl bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 font-bold text-xs disabled:opacity-50 cursor-pointer"
            >
              Annuler la commande
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`rounded-3xl p-6 border transition-all ${
        isCompleted
          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
          : isEscrowLocked
          ? 'bg-gradient-to-r from-purple-50 via-white to-purple-50 border-purple-200 text-purple-950'
          : 'bg-gray-50 border-gray-200 text-gray-900'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              isCompleted
                ? 'bg-emerald-600 text-white'
                : 'bg-purple-700 text-white'
            }`}
          >
            {isCompleted ? <CheckCircle2 className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <h4 className="text-sm font-black flex items-center gap-1.5">
              <span>{isCompleted ? 'Réception confirmée — Reversement créé / effectué' : 'Paiement confirmé — En attente de livraison'}</span>
              <ShieldCheck className="w-4 h-4 text-purple-700" />
            </h4>
            <p className="text-xs text-gray-600 mt-1 max-w-xl">
              {isCompleted
                ? 'L\'acheteur a confirmé la conformité de l\'article. Le reversement net au vendeur est suivi dans l\'espace financier Wave Business.'
                : 'Le paiement Wave a été confirmé et comptabilisé en attente de livraison (suivi comptable interne RevibeFlip). Confirmez la réception à l\'arrivée du colis.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canConfirmReceipt && (
            <button
              type="button"
              onClick={onConfirmReceipt}
              disabled={confirmingReceipt}
              className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md shadow-emerald-600/20 transition-all active:scale-95 flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{confirmingReceipt ? 'Validation...' : 'Confirmer la réception conforme'}</span>
            </button>
          )}

          {canOpenDispute && (
            <button
              type="button"
              onClick={onOpenDisputeModal}
              className="px-4 py-3 rounded-2xl bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Ouvrir un litige</span>
            </button>
          )}

          {isBuyer && isCompleted && (
            <button
              type="button"
              onClick={onOpenReviewModal}
              className="px-5 py-3 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-black text-xs shadow-md shadow-purple-700/20 transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Laisser un avis (1-5★)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
