/**
 * Page de Détail et Suivi de Commande ReVibe FliP
 * 
 * Affichage complet d'une commande passée ou reçue :
 *  * - Frise chronologique interactive du statut de livraison et du séquestre
 *  * - Récapitulatif des articles, adresse d'expédition et montant consigné sous séquestre
 *  * - Actions selon le rôle : confirmer l'envoi (vendeur), valider la réception conforme (acheteur)
 */

import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { orderApi, paymentApi, reviewApi, uploadApi } from '../services/api';
import { DisputeItem, DisputeReason, Order, PaymentMethod } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ChevronLeft, AlertCircle, RefreshCw, AlertTriangle, Upload, Send } from 'lucide-react';
import { OrderStatusTimeline } from '../components/order/OrderStatusTimeline';
import { OrderEscrowCard } from '../components/order/OrderEscrowCard';
import { OrderDeliveryCard } from '../components/order/OrderDeliveryCard';
import { OrderSummaryCard } from '../components/order/OrderSummaryCard';
import { OrderReviewModal } from '../components/order/OrderReviewModal';
import { WaveManualPaymentPanel } from '../components/checkout/WaveManualPaymentPanel';
import { Modal } from '../components/common/Modal';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { isAllowedPayTechUrl } from '../utils/payTechUrl';
import {
  describePaymentError,
  extractPaymentErrorInput,
  PaymentErrorDescription,
} from '../utils/paymentErrorMessages';

export const OrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedTracking, setCopiedTracking] = useState(false);
  const [confirmingReceipt, setConfirmingReceipt] = useState(false);
  const [isReceiptConfirmOpen, setIsReceiptConfirmOpen] = useState(false);
  const [paymentActionLoading, setPaymentActionLoading] = useState(false);
  const [paymentError, setPaymentError] = useState<PaymentErrorDescription | null>(null);
  const paymentLockRef = useRef(false);

  // Review modal state
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  // Disputes state
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [isDisputeModalOpen, setIsDisputeModalOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState<DisputeReason>('NOT_RECEIVED');
  const [disputeDesc, setDisputeDesc] = useState('');
  const [disputeProofUrl, setDisputeProofUrl] = useState('');
  const [disputeSubmitting, setDisputeSubmitting] = useState(false);
  const [additionalInfoText, setAdditionalInfoText] = useState('');
  const [additionalInfoSubmitting, setAdditionalInfoSubmitting] = useState(false);

  const formatPrice = (amount: number) => {
    return new Intl.NumberFormat('fr-FR').format(amount) + ' FCFA';
  };

  const fetchOrder = (isManualRefresh = false) => {
    if (!id) return;
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    const numId = Number(id);

    orderApi
      .getById(numId)
      .then((res) => {
        if (res.data?.data) {
          setOrder(res.data.data);
          setLastUpdatedAt(new Date());
          orderApi
            .getDisputes(numId)
            .then((dRes) => {
              if (dRes.data?.data) setDisputes(dRes.data.data);
            })
            .catch(() => {});
        } else {
          setError('Commande introuvable.');
        }
      })
      .catch(() => {
        setError('Impossible de charger les détails de cette commande.');
      })
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  };

  useEffect(() => {
    fetchOrder();
  }, [id]);

  // Actualisation automatique toutes les 15 s tant que le paiement Wave est en cours de vérification
  const isAwaitingFinanceVerification =
    order?.payment?.status === 'PENDING_VERIFICATION' ||
    order?.payment?.status === 'FUNDS_VERIFIED';

  useEffect(() => {
    if (!isAwaitingFinanceVerification) return;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchOrder(true);
      }
    }, 15_000);
    return () => window.clearInterval(intervalId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAwaitingFinanceVerification, id]);

  const handleRetryPayment = async (method: PaymentMethod) => {
    if (!order || paymentLockRef.current) return;
    paymentLockRef.current = true;
    setPaymentActionLoading(true);
    setPaymentError(null);
    try {
      const phone = order.deliveryPhone || user?.phone || '';
      const res = await paymentApi.initiate({
        orderId: order.id,
        paymentMethod: method,
        phoneNumber: phone,
      });
      const initData = res.data?.data;
      if (initData?.providerMode === 'WAVE_MANUAL' || (initData && !initData.redirectUrl)) {
        fetchOrder(true);
        return;
      }
      const redirectUrl = initData?.redirectUrl;
      if (!isAllowedPayTechUrl(redirectUrl)) {
        setPaymentError(describePaymentError({}));
        return;
      }
      sessionStorage.setItem('revibe_pending_payment_order_id', String(order.id));
      window.location.href = redirectUrl!;
    } catch (err: any) {
      setPaymentError(describePaymentError(extractPaymentErrorInput(err)));
    } finally {
      paymentLockRef.current = false;
      setPaymentActionLoading(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!order || paymentLockRef.current) return;
    paymentLockRef.current = true;
    setPaymentActionLoading(true);
    setPaymentError(null);
    try {
      await paymentApi.verifyByOrder(order.id);
      fetchOrder(true);
    } catch (err: any) {
      setPaymentError(describePaymentError(extractPaymentErrorInput(err)));
    } finally {
      paymentLockRef.current = false;
      setPaymentActionLoading(false);
    }
  };

  const handleConfirmReceipt = () => {
    if (!order) return;
    setIsReceiptConfirmOpen(true);
  };

  const confirmReceiptAction = async () => {
    if (!order) return;
    try {
      setConfirmingReceipt(true);
      await orderApi.confirmReceipt(order.id);
      fetchOrder();
      setIsReceiptConfirmOpen(false);
      setIsReviewModalOpen(true);
    } catch (err: any) {
      showToast(
        err.response?.data?.message || 'Erreur lors de la confirmation de réception.',
        'danger'
      );
    } finally {
      setConfirmingReceipt(false);
    }
  };

  const handleCopyTracking = () => {
    if (order?.delivery?.trackingNumber) {
      navigator.clipboard.writeText(order.delivery.trackingNumber);
      setCopiedTracking(true);
      setTimeout(() => setCopiedTracking(false), 2000);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    try {
      setReviewSubmitting(true);
      await reviewApi.create({
        orderId: order.id,
        rating,
        comment: reviewComment,
      });
      setReviewSubmitted(true);
    } catch (err: any) {
      showToast(
        err.response?.data?.message || "Erreur lors de l'enregistrement de l'avis.",
        'danger'
      );
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleUploadDisputeProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadApi.uploadFile(file, 'disputes');
      if (res.data?.data) setDisputeProofUrl(res.data.data);
    } catch {
      showToast('Erreur lors du téléversement du justificatif.', 'danger');
    }
  };

  const handleOpenDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !disputeDesc.trim()) return;
    setDisputeSubmitting(true);
    try {
      await orderApi.openDispute(order.id, {
        reason: disputeReason,
        description: disputeDesc.trim(),
        proofUrls: disputeProofUrl ? [disputeProofUrl] : [],
      });
      setIsDisputeModalOpen(false);
      setDisputeDesc('');
      setDisputeProofUrl('');
      showToast('Litige enregistré. Le reversement est bloqué pendant l’examen.', 'success');
      fetchOrder(true);
    } catch (err: any) {
      showToast(err?.response?.data?.message || "Impossible d'ouvrir ce litige.", 'danger');
    } finally {
      setDisputeSubmitting(false);
    }
  };

  const handleSubmitAdditionalDisputeInfo = async (disputeId: number) => {
    if (!additionalInfoText.trim()) return;
    setAdditionalInfoSubmitting(true);
    try {
      await orderApi.submitDisputeInfo(disputeId, {
        additionalInfo: additionalInfoText.trim(),
      });
      setAdditionalInfoText('');
      showToast('Informations complémentaires envoyées.', 'success');
      fetchOrder(true);
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Erreur lors de la soumission.', 'danger');
    } finally {
      setAdditionalInfoSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-3 px-4">
        <div className="w-9 h-9 border-3 border-purple-600 border-t-transparent rounded-full motion-safe:animate-spin" />
        <p className="text-xs font-bold text-gray-500">Chargement des détails de la commande...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div role="alert" className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
          <AlertCircle className="w-7 h-7" />
        </div>
        <h2 className="text-base font-black text-gray-900">{error || 'Commande introuvable'}</h2>
        <p className="text-xs text-gray-500">
          Vérifiez votre connexion puis réessayez, ou retournez à la liste de vos commandes.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => fetchOrder(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-gray-50 border border-gray-200 text-xs font-bold text-gray-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Réessayer</span>
          </button>
          <Link
            to="/profile?tab=purchases"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-xs font-bold text-white"
          >
            <span>Retour à mes commandes</span>
          </Link>
        </div>
      </div>
    );
  }

  const isBuyer = order.buyer?.id === user?.id;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Retour et En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={isBuyer ? '/profile' : '/seller?tab=finances'}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-purple-700 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>{isBuyer ? 'Mes commandes' : 'Espace vendeur'}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-gray-500">Commande :</span>
            <span className="font-mono font-black text-gray-900 bg-gray-100 px-2 py-0.5 rounded-md">
              {order.orderNumber}
            </span>
          </div>
          <button
            type="button"
            onClick={() => fetchOrder(true)}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-gray-700 hover:text-purple-700 hover:border-purple-300 font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
          {lastUpdatedAt && (
            <span className="text-[11px] text-gray-400">
              Mis à jour à {lastUpdatedAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>
      </div>

      {/* 1. Chronologie de commande */}
      <OrderStatusTimeline order={order} />

      {paymentError && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-1">
          <div className="flex items-center gap-2 font-black">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{paymentError.title}</span>
          </div>
          <p className="text-rose-800">{paymentError.action}</p>
        </div>
      )}

      {/* 2. Statut Séquestre & Bouton de confirmation */}
      <OrderEscrowCard
        order={order}
        isBuyer={isBuyer}
        onConfirmReceipt={handleConfirmReceipt}
        confirmingReceipt={confirmingReceipt}
        onOpenReviewModal={() => setIsReviewModalOpen(true)}
        onOpenDisputeModal={() => setIsDisputeModalOpen(true)}
        onRetryPayment={handleRetryPayment}
        onVerifyPayment={handleVerifyPayment}
        paymentActionLoading={paymentActionLoading}
        hasOpenDispute={disputes.some((d) => ['OPEN', 'UNDER_REVIEW', 'INFO_REQUESTED'].includes(d.status))}
      />

      {isBuyer &&
        (order.status === 'PENDING_PAYMENT' || order.status === 'AWAITING_PAYMENT') &&
        order.payment?.status !== 'SUCCESS' && (
          <div className="bg-white rounded-3xl p-6 border border-gray-200 shadow-xs space-y-3">
            {isAwaitingFinanceVerification && (
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-cyan-800 bg-cyan-50/70 border border-cyan-100 px-3 py-1.5 rounded-xl">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-cyan-600 animate-pulse" />
                  <span>Actualisation automatique en direct (toutes les 15 s)</span>
                </span>
                <button
                  type="button"
                  onClick={() => fetchOrder(true)}
                  disabled={refreshing}
                  className="text-cyan-900 underline hover:text-purple-700 cursor-pointer disabled:opacity-50"
                >
                  {refreshing ? 'Vérification...' : 'Vérifier maintenant'}
                </button>
              </div>
            )}
            <WaveManualPaymentPanel
              orderId={order.id}
              orderNumber={order.orderNumber}
              amount={order.totalAmount}
              defaultPhone={order.deliveryPhone || user?.phone || ''}
              existingPayment={order.payment || null}
              onProofSubmitted={() => fetchOrder(true)}
            />
          </div>
        )}

      {disputes.length > 0 && (
        <div className="bg-white rounded-3xl p-6 border border-rose-200 shadow-xs space-y-4 text-xs">
          <div className="flex items-center gap-2 text-rose-800 font-black">
            <AlertTriangle className="w-4 h-4" />
            <span>Litiges et réclamations sur cette commande</span>
          </div>
          {disputes.map((d) => (
            <div key={d.id} className="p-4 rounded-2xl bg-rose-50/50 border border-rose-100 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-gray-900">Litige {d.id} — {d.reasonLabel}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-black text-[10px]">
                  {d.statusLabel}
                </span>
              </div>
              <p className="text-gray-700">{d.description}</p>
              {d.requestedInfoMessage && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2">
                  <p className="font-black text-[11px]">Demande de précision de l&apos;administrateur :</p>
                  <p>{d.requestedInfoMessage}</p>
                  {isBuyer && d.status === 'INFO_REQUESTED' && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={additionalInfoText}
                        onChange={(e) => setAdditionalInfoText(e.target.value)}
                        placeholder="Votre réponse détaillée..."
                        className="flex-1 px-3 py-2 rounded-xl bg-white border border-amber-300 text-gray-900"
                      />
                      <button
                        type="button"
                        onClick={() => handleSubmitAdditionalDisputeInfo(d.id)}
                        disabled={additionalInfoSubmitting}
                        className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Envoyer</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              {d.decisionJustification && (
                <p className="text-[11px] font-bold text-gray-800">
                  Décision administrateur : {d.decisionJustification}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modale ouverture de litige */}
      <Modal
        isOpen={isDisputeModalOpen}
        onClose={() => !disputeSubmitting && setIsDisputeModalOpen(false)}
        title={`Ouvrir un litige — Commande ${order.orderNumber}`}
        subtitle="Le reversement au vendeur sera suspendu jusqu'à résolution."
        maxWidthClassName="max-w-md"
      >
        <form onSubmit={handleOpenDisputeSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-bold text-gray-800 mb-1">Motif du litige *</label>
            <select
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value as DisputeReason)}
              className="w-full px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900"
            >
              <option value="NOT_RECEIVED">Produit non reçu</option>
              <option value="DAMAGED">Produit endommagé</option>
              <option value="NOT_AS_DESCRIBED">Produit différent de la description</option>
              <option value="INCOMPLETE">Produit incomplet</option>
              <option value="OTHER">Autre problème</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-gray-800 mb-1">Description détaillée *</label>
            <textarea
              required
              rows={4}
              value={disputeDesc}
              onChange={(e) => setDisputeDesc(e.target.value)}
              placeholder="Décrivez précisément le problème constaté..."
              className="w-full px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-900"
            />
          </div>
          <div>
            <label className="block font-bold text-gray-800 mb-1">Photo justificative (facultatif)</label>
            <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-gray-50 border border-dashed border-gray-300 hover:border-purple-500 cursor-pointer font-bold">
              <Upload className="w-4 h-4 text-purple-700" />
              <span>{disputeProofUrl ? 'Photo jointe' : 'Ajouter une preuve photo'}</span>
              <input type="file" accept="image/*" onChange={handleUploadDisputeProof} className="hidden" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsDisputeModalOpen(false)}
              className="px-4 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-bold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={disputeSubmitting}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black cursor-pointer"
            >
              {disputeSubmitting ? 'Envoi...' : 'Déclarer le litige'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 3. Détails en 2 colonnes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <OrderDeliveryCard
          order={order}
          copiedTracking={copiedTracking}
          onCopyTracking={handleCopyTracking}
        />
        <OrderSummaryCard order={order} formatPrice={formatPrice} />
      </div>

      {/* 4. Modale d'évaluation */}
      <OrderReviewModal
        isOpen={isReviewModalOpen}
        onClose={() => {
          setIsReviewModalOpen(false);
          setReviewSubmitted(false);
        }}
        rating={rating}
        setRating={setRating}
        reviewComment={reviewComment}
        setReviewComment={setReviewComment}
        reviewSubmitting={reviewSubmitting}
        reviewSubmitted={reviewSubmitted}
        onSubmit={handleSubmitReview}
      />

      <ConfirmModal
        isOpen={isReceiptConfirmOpen}
        title="Confirmer la réception conforme ?"
        message="Avez-vous bien reçu l'article conforme à la description ? Cette action libérera définitivement les fonds sous séquestre au vendeur."
        confirmLabel="Confirmer la réception"
        variant="primary"
        loading={confirmingReceipt}
        onCancel={() => {
          if (!confirmingReceipt) setIsReceiptConfirmOpen(false);
        }}
        onConfirm={confirmReceiptAction}
      />
    </div>
  );
};
