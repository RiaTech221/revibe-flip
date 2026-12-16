/**
 * Page de Retour Paiement PayTech ReVibe FliP
 *
 * Vérifie côté serveur le statut réel du paiement après redirection depuis PayTech
 * (succès, annulation ou échec) et affiche le résultat synchronisé avec la base.
 */

import React, { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { orderApi, paymentApi, contactUnlockApi } from '../services/api';
import { ContactUnlockStatus, Order, Payment } from '../types';
import { PENDING_CONTACT_UNLOCK_KEY } from '../components/common/SellerPhoneUnlockModal';
import { amountsFromOrder } from '../utils/orderAmounts';
import {
  describePaymentError,
  extractPaymentErrorInput,
  PaymentErrorDescription,
} from '../utils/paymentErrorMessages';
import {
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  ArrowRight,
  ShoppingBag,
  ShieldCheck,
  Phone,
} from 'lucide-react';

interface PendingContactUnlock {
  reference: string;
  sellerId: number;
  sellerName?: string;
  returnPath?: string;
}

export const PaymentReturnPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const statusParam = (searchParams.get('status') || '').toLowerCase();
  const orderIdParam = searchParams.get('orderId');

  const resolvedOrderId = Number(
    orderIdParam || sessionStorage.getItem('revibe_pending_payment_order_id') || 0
  );

  const [pendingUnlock] = useState<PendingContactUnlock | null>(() => {
    if (orderIdParam) return null;
    try {
      const raw = sessionStorage.getItem(PENDING_CONTACT_UNLOCK_KEY);
      return raw ? (JSON.parse(raw) as PendingContactUnlock) : null;
    } catch {
      return null;
    }
  });

  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [unlockResult, setUnlockResult] = useState<ContactUnlockStatus | null>(null);
  const [errorInfo, setErrorInfo] = useState<PaymentErrorDescription | null>(null);

  const isCancelReturn =
    statusParam === 'cancel' ||
    statusParam === 'cancelled' ||
    statusParam === 'failed' ||
    window.location.pathname.endsWith('/cancel');

  const syncPaymentState = useCallback(async () => {
    if (!resolvedOrderId && pendingUnlock?.reference) {
      setVerifying(true);
      setErrorInfo(null);
      try {
        let currentUnlock: ContactUnlockStatus | null = null;
        const maxAttempts = isCancelReturn ? 1 : 3;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          const res = await contactUnlockApi.verify(pendingUnlock.reference);
          currentUnlock = res.data?.data || null;
          if (currentUnlock && (currentUnlock.unlocked || currentUnlock.status === 'FAILED')) {
            break;
          }
          if (attempt < maxAttempts - 1) {
            await new Promise((resolve) => setTimeout(resolve, 1500));
          }
        }
        setUnlockResult(currentUnlock);
        if (currentUnlock?.unlocked || currentUnlock?.status === 'FAILED') {
          try {
            sessionStorage.removeItem(PENDING_CONTACT_UNLOCK_KEY);
          } catch {
            // ignore
          }
        }
      } catch (err: any) {
        setErrorInfo(describePaymentError(extractPaymentErrorInput(err)));
      } finally {
        setLoading(false);
        setVerifying(false);
      }
      return;
    }

    if (!resolvedOrderId) {
      setErrorInfo(describePaymentError({ status: 400, message: 'Commande introuvable' }));
      setLoading(false);
      return;
    }

    setVerifying(true);
    setErrorInfo(null);
    try {
      let currentPayment: Payment | null = null;
      const maxAttempts = isCancelReturn ? 1 : 3;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const verifyRes = await paymentApi.verifyByOrder(resolvedOrderId);
        currentPayment = verifyRes.data?.data || null;
        if (currentPayment && currentPayment.status !== 'INITIATED') {
          break;
        }
        if (attempt < maxAttempts - 1) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      }

      const orderRes = await orderApi.getById(resolvedOrderId);
      const fetchedOrder = orderRes.data?.data || null;
      setOrder(fetchedOrder);
      setPayment(currentPayment || fetchedOrder?.payment || null);

      if (
        currentPayment?.status === 'SUCCESS' ||
        fetchedOrder?.status === 'PAID_ESCROW_LOCKED' ||
        fetchedOrder?.status === 'CANCELLED' ||
        fetchedOrder?.status === 'EXPIRED'
      ) {
        sessionStorage.removeItem('revibe_pending_payment_order_id');
      }
    } catch (err: any) {
      setErrorInfo(describePaymentError(extractPaymentErrorInput(err)));
    } finally {
      setLoading(false);
      setVerifying(false);
    }
  }, [resolvedOrderId, pendingUnlock, isCancelReturn]);

  useEffect(() => {
    syncPaymentState();
  }, [syncPaymentState]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4 px-4">
        <div className="w-12 h-12 border-4 border-purple-700 border-t-transparent rounded-full animate-spin" />
        <h2 className="text-base font-black text-gray-900">
          Vérification de votre paiement Mobile Money...
        </h2>
        <p className="text-xs text-gray-500 text-center max-w-sm">
          Nous confirmons le statut de la transaction auprès de PayTech. Veuillez patienter quelques secondes.
        </p>
      </div>
    );
  }

  if (!resolvedOrderId && pendingUnlock) {
    const unlockOk = unlockResult?.unlocked && unlockResult.sellerPhone;
    const unlockFailed = !unlockOk && (unlockResult?.status === 'FAILED' || isCancelReturn);

    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="bg-white rounded-3xl p-7 border border-gray-150 shadow-sm text-center space-y-5">
          {unlockOk ? (
            <>
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-black text-gray-900">
                  Numéro du vendeur débloqué !
                </h1>
                <p className="text-xs text-gray-600">
                  Vous pouvez maintenant contacter{' '}
                  <strong>{unlockResult?.sellerName || pendingUnlock.sellerName || 'le vendeur'}</strong>.
                </p>
              </div>
              <a
                href={`tel:${unlockResult?.sellerPhone}`}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-base font-black"
              >
                <Phone className="w-4 h-4 text-emerald-600" />
                <span>{unlockResult?.sellerPhone}</span>
              </a>
            </>
          ) : unlockFailed ? (
            <>
              <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <XCircle className="w-9 h-9" />
              </div>
              <h1 className="text-xl font-black text-gray-900">Le paiement n&apos;a pas abouti</h1>
              <p className="text-xs text-gray-600">
                Le règlement pour débloquer le numéro du vendeur n&apos;a pas été confirmé.
              </p>
            </>
          ) : (
            <>
              <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                <Clock className="w-9 h-9" />
              </div>
              <h1 className="text-xl font-black text-gray-900">
                {errorInfo ? errorInfo.title : 'Paiement en attente de confirmation'}
              </h1>
              <p className="text-xs text-gray-600">
                {errorInfo
                  ? errorInfo.action
                  : 'La confirmation PayTech est en cours. Actualisez le statut dans quelques instants.'}
              </p>
            </>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            {!unlockOk && !unlockFailed && (
              <button
                type="button"
                onClick={() => syncPaymentState()}
                disabled={verifying}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${verifying ? 'animate-spin' : ''}`} />
                <span>Actualiser le statut</span>
              </button>
            )}
            <Link
              to={pendingUnlock.returnPath || '/catalog'}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black"
            >
              <span>Retourner</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isSuccess =
    payment?.status === 'SUCCESS' || order?.status === 'PAID_ESCROW_LOCKED';
  const isOrderClosed = order?.status === 'CANCELLED' || order?.status === 'EXPIRED';
  const isPaymentNotCompleted =
    !isSuccess && (payment?.status === 'FAILED' || isOrderClosed || isCancelReturn);

  const formattedExpiration = order?.reservationExpiresAt
    ? (() => {
        const d = new Date(order.reservationExpiresAt);
        if (Number.isNaN(d.getTime())) return null;
        return d.toLocaleString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        });
      })()
    : null;

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="bg-white rounded-3xl p-7 border border-gray-150 shadow-sm text-center space-y-5">
        {isSuccess ? (
          <>
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-black">
                <ShieldCheck className="w-3.5 h-3.5" />
                Fonds sécurisés sous séquestre
              </span>
              <h1 className="text-xl font-black text-gray-900">
                Paiement confirmé !
              </h1>
              <p className="text-xs text-gray-600 leading-relaxed">
                Votre règlement via{' '}
                <strong>{payment?.paymentMethodName || 'Mobile Money'}</strong> pour la commande{' '}
                <strong className="font-mono">{order?.orderNumber}</strong> a été validé.
              </p>
            </div>
          </>
        ) : isPaymentNotCompleted ? (
          <>
            <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <XCircle className="w-9 h-9" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-black text-gray-900">
                {isOrderClosed ? 'Réservation expirée ou commande fermée' : "Le paiement n'a pas abouti"}
              </h1>
              <p className="text-xs text-gray-600 leading-relaxed">
                {isOrderClosed ? (
                  <>
                    Le délai de paiement est dépassé et l'article a été remis en vente. Vous pouvez revenir sur l'annonce pour commander à nouveau.
                  </>
                ) : (
                  <>
                    Le paiement n'a pas été confirmé, mais votre commande{' '}
                    {order?.orderNumber ? <strong className="font-mono">{order.orderNumber}</strong> : null}{' '}
                    est conservée. Vous pouvez réessayer ou choisir un autre moyen de paiement depuis son suivi.
                    L'article reste réservé pendant un temps limité
                    {formattedExpiration ? ` (jusqu'au ${formattedExpiration})` : ''}.
                  </>
                )}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
              <Clock className="w-9 h-9" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-black text-gray-900">
                {errorInfo ? errorInfo.title : 'Paiement en attente de confirmation'}
              </h1>
              <p className="text-xs text-gray-600 leading-relaxed">
                {errorInfo
                  ? errorInfo.action
                  : "La confirmation de paiement est encore en cours de traitement. Vous pouvez actualiser le statut ci-dessous."}
              </p>
            </div>
          </>
        )}

        {order && (() => {
          const amounts = amountsFromOrder(order);
          return (
            <div className="bg-slate-50 rounded-2xl p-4 text-left text-xs space-y-2 border border-gray-150">
              <div className="flex justify-between">
                <span className="text-gray-500">Article :</span>
                <span className="font-bold text-gray-900 truncate max-w-[230px]">
                  {order.productTitle}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Prix de l'article :</span>
                <span className="font-bold text-gray-900">
                  {amounts.itemPrice.toLocaleString('fr-FR')} FCFA
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Frais de validation (1 %) :</span>
                <span className="font-bold text-purple-700">
                  + {amounts.validationFee.toLocaleString('fr-FR')} FCFA
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Frais de livraison :</span>
                <span className="font-bold text-gray-900">
                  {amounts.deliveryFee > 0
                    ? `+ ${amounts.deliveryFee.toLocaleString('fr-FR')} FCFA`
                    : 'Gratuit (0 FCFA)'}
                </span>
              </div>
              <div className="pt-2 border-t border-gray-200 flex justify-between">
                <span className="font-bold text-gray-900">Montant total :</span>
                <span className="font-black text-purple-700">
                  {amounts.totalAmount.toLocaleString('fr-FR')} FCFA
                </span>
              </div>
              {payment?.transactionReference && (
                <div className="flex justify-between">
                  <span className="text-gray-500">Référence :</span>
                  <span className="font-mono font-bold text-gray-800">
                    {payment.transactionReference}
                  </span>
                </div>
              )}
            </div>
          );
        })()}

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          {!isSuccess && !isOrderClosed && resolvedOrderId > 0 && (
            <button
              type="button"
              onClick={() => syncPaymentState()}
              disabled={verifying}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black transition-all disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${verifying ? 'animate-spin' : ''}`} />
              <span>Actualiser le statut</span>
            </button>
          )}

          {isOrderClosed && order?.productId && (
            <Link
              to={`/product/${order.productId}`}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black transition-all"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Revoir l'article</span>
            </Link>
          )}

          {resolvedOrderId > 0 && (
            <Link
              to={`/orders/${resolvedOrderId}`}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-black transition-all"
            >
              <span>Voir la commande</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}

          <Link
            to="/catalog"
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition-all"
          >
            <span>Catalogue</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default PaymentReturnPage;
