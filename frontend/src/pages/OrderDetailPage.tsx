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
import { orderApi, paymentApi, reviewApi } from '../services/api';
import { Order, PaymentMethod } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ChevronLeft, AlertCircle, RefreshCw } from 'lucide-react';
import { OrderStatusTimeline } from '../components/order/OrderStatusTimeline';
import { OrderEscrowCard } from '../components/order/OrderEscrowCard';
import { OrderDeliveryCard } from '../components/order/OrderDeliveryCard';
import { OrderSummaryCard } from '../components/order/OrderSummaryCard';
import { OrderReviewModal } from '../components/order/OrderReviewModal';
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
      const redirectUrl = res.data?.data?.redirectUrl;
      if (!isAllowedPayTechUrl(redirectUrl)) {
        setPaymentError(describePaymentError({}));
        return;
      }
      sessionStorage.setItem('revibe_pending_payment_order_id', String(order.id));
      window.location.href = redirectUrl;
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

      {/* 2. Statut Séquestre & Bouton de confirmation (Point d'intégration : annulation volontaire de commande) */}
      <OrderEscrowCard
        order={order}
        isBuyer={isBuyer}
        onConfirmReceipt={handleConfirmReceipt}
        confirmingReceipt={confirmingReceipt}
        onOpenReviewModal={() => setIsReviewModalOpen(true)}
        onRetryPayment={handleRetryPayment}
        onVerifyPayment={handleVerifyPayment}
        paymentActionLoading={paymentActionLoading}
      />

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
