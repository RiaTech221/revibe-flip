import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Truck,
  ShieldCheck,
  CheckCircle2,
  Lock,
  ArrowRight,
  AlertCircle,
  Smartphone,
  Phone,
  MapPin,
  User as UserIcon,
  Handshake,
  ChevronLeft,
} from 'lucide-react';
import { Product, DeliveryMode, PaymentMethod } from '../../types';
import { cartApi, orderApi, paymentApi, PaymentInitiationResponse } from '../../services/api';
import { WaveManualPaymentPanel } from './WaveManualPaymentPanel';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { Modal } from '../common/Modal';
import { estimateOrderAmounts } from '../../utils/orderAmounts';
import { isAllowedPayTechUrl } from '../../utils/payTechUrl';
import { isAllowedWavePaymentUrl } from '../../utils/wavePaymentUrl';
import {
  describePaymentError,
  extractPaymentErrorInput,
  PaymentErrorDescription,
} from '../../utils/paymentErrorMessages';
import {
  CHECKOUT_STEPS,
  CheckoutStepId,
  getCheckoutStepIndex,
  nextCheckoutStep,
  prevCheckoutStep,
  validateCheckoutStep,
} from '../../utils/checkoutSteps';

interface CheckoutFlowModalProps {
  isOpen: boolean;
  onClose: () => void;
  product?: Product;
  cartProducts?: Product[];
}

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  WAVE: 'Wave Sénégal',
  ORANGE_MONEY: 'Orange Money',
  FREE_MONEY: 'Free Money',
};

/**
 * Tunnel de commande par étapes en modale (Livraison -> Paiement -> Confirmation).
 * Conserve la séquence serveur (création de commande, initiation PayTech, redirection validée)
 * avec verrou synchrone anti double envoi et réutilisation de pendingOrderId.
 */
export const CheckoutFlowModal: React.FC<CheckoutFlowModalProps> = ({
  isOpen,
  onClose,
  product,
  cartProducts,
}) => {
  const { user } = useAuth();
  const { removeFromCart, refreshCart } = useCart();
  const navigate = useNavigate();

  const effectiveProducts: Product[] =
    cartProducts && cartProducts.length > 0 ? cartProducts : product ? [product] : [];
  const isCartCheckout = Boolean(cartProducts && cartProducts.length > 0);
  const primaryProduct = effectiveProducts[0];

  const [step, setStep] = useState<CheckoutStepId>('DELIVERY');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('HOME_DELIVERY');
  const [clientName, setClientName] = useState(user?.fullName || '');
  const [deliveryAddress, setDeliveryAddress] = useState(user?.address || '');
  const [deliveryCity, setDeliveryCity] = useState(user?.city || 'Dakar');
  const [deliveryPhone, setDeliveryPhone] = useState(user?.phone || '');
  const [deliveryNotes, setDeliveryNotes] = useState('');

  const selectedPaymentMethod: PaymentMethod = 'WAVE';
  const [paymentPhone, setPaymentPhone] = useState(user?.phone || '');

  const [processingOrder, setProcessingOrder] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<number | null>(null);
  const [waveManualSession, setWaveManualSession] = useState<PaymentInitiationResponse | null>(null);
  const [waveProofSubmitted, setWaveProofSubmitted] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<PaymentErrorDescription | null>(null);
  const submitLockRef = useRef(false);

  const itemsSubtotal = effectiveProducts.reduce((sum, p) => sum + (Number(p.price) || 0), 0);
  const { itemPrice, validationFee, deliveryFee, totalAmount } = estimateOrderAmounts(
    itemsSubtotal,
    deliveryMode
  );

  const stepIndex = getCheckoutStepIndex(step);
  const imageSrc =
    primaryProduct?.primaryImage ||
    (primaryProduct?.images && primaryProduct.images[0]) ||
    '/placeholder-product.svg';

  const handleNext = () => {
    setPaymentError(null);
    const err = validateCheckoutStep(step, {
      deliveryMode,
      clientName,
      deliveryPhone,
      deliveryCity,
      deliveryAddress,
      paymentPhone,
    });
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);
    setStep(nextCheckoutStep(step));
  };

  const handleBack = () => {
    setValidationError(null);
    setPaymentError(null);
    if (waveManualSession) {
      if (waveProofSubmitted) {
        onClose();
        return;
      }
      setWaveManualSession(null);
      setStep('CONFIRMATION');
      return;
    }
    if (step === 'DELIVERY') {
      onClose();
      return;
    }
    setStep(prevCheckoutStep(step));
  };

  const handleGoToStep = (targetStep: CheckoutStepId) => {
    if (processingOrder || waveProofSubmitted) return;
    setValidationError(null);
    setPaymentError(null);
    setWaveManualSession(null);
    setStep(targetStep);
  };

  const handleConfirmAndPay = async () => {
    if (submitLockRef.current) return;

    const err = validateCheckoutStep('CONFIRMATION', {
      deliveryMode,
      clientName,
      deliveryPhone,
      deliveryCity,
      deliveryAddress,
      paymentPhone,
    });
    if (err) {
      setValidationError(err);
      return;
    }

    submitLockRef.current = true;
    setValidationError(null);
    setPaymentError(null);
    setProcessingOrder(true);

    try {
      const deliveryPayload = {
        deliveryMode,
        deliveryAddress:
          deliveryMode === 'HOME_DELIVERY'
            ? deliveryAddress
            : 'Remise en main propre convenue',
        deliveryCity,
        deliveryPhone,
        deliveryNotes,
      };
      let orderId = pendingOrderId;
      if (!isCartCheckout) {
        // Le backend réutilise automatiquement la commande PENDING_PAYMENT existante
        // pour cet acheteur/article et met à jour adresse, mode de livraison et montant sans doublon.
        const orderRes = await orderApi.create({
          productId: primaryProduct.id,
          ...deliveryPayload,
        });
        orderId = orderRes.data.data.id;
        setPendingOrderId(orderId);
      } else if (!orderId) {
        const orderRes = await cartApi.checkout(deliveryPayload);
        orderId = orderRes.data.data.id;
        setPendingOrderId(orderId);
      }

      if (!orderId) {
        throw new Error('Impossible de préparer la commande.');
      }

      const payRes = await paymentApi.initiate({
        orderId,
        paymentMethod: selectedPaymentMethod,
        phoneNumber: paymentPhone || deliveryPhone,
      });

      try {
        if (!isCartCheckout && primaryProduct?.id) {
          await removeFromCart(primaryProduct.id);
        }
        await refreshCart();
      } catch {
        // Ignoré si déjà retiré
      }

      const initData = payRes.data?.data;
      if (initData?.providerMode === 'WAVE_API' && isAllowedWavePaymentUrl(initData.redirectUrl)) {
        sessionStorage.setItem('revibe_pending_payment_order_id', String(orderId));
        window.location.href = initData.redirectUrl!;
        return;
      }

      if (initData?.providerMode === 'WAVE_MANUAL' || (initData && !initData.redirectUrl)) {
        setWaveManualSession(initData);
        return;
      }

      const redirectUrl = initData?.redirectUrl;
      if (!isAllowedPayTechUrl(redirectUrl)) {
        setPaymentError(describePaymentError({}));
        return;
      }

      sessionStorage.setItem('revibe_pending_payment_order_id', String(orderId));
      window.location.href = redirectUrl!;
    } catch (e: any) {
      setPaymentError(describePaymentError(extractPaymentErrorInput(e)));
    } finally {
      submitLockRef.current = false;
      setProcessingOrder(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!processingOrder) onClose();
      }}
      closeOnBackdropClick={!processingOrder}
      title="Finalisation de votre achat"
      subtitle={
        waveManualSession
          ? `Commande ${waveManualSession.orderNumber} — Paiement Wave Business`
          : `Étape ${stepIndex + 1}/${CHECKOUT_STEPS.length} — ${CHECKOUT_STEPS[stepIndex]?.label}`
      }
      maxWidthClassName="max-w-lg"
      icon={
        <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
          <ShieldCheck className="w-4 h-4" />
        </div>
      }
      footer={
        waveManualSession ? (
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
            {!waveProofSubmitted && (
              <button
                type="button"
                onClick={handleBack}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Précédent</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(`/orders/${waveManualSession.orderId}`);
              }}
              className="flex-1 min-h-[42px] py-2.5 px-4 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold cursor-pointer"
            >
              {waveProofSubmitted ? 'Voir ma commande' : 'Payer plus tard'}
            </button>
          </div>
        ) : (
        <div className="flex items-center justify-between gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={handleBack}
            disabled={processingOrder}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Retour</span>
          </button>

          {step !== 'CONFIRMATION' ? (
            <button
              type="button"
              onClick={handleNext}
              className="flex-1 min-h-[44px] py-3 px-4 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black inline-flex items-center justify-center gap-2 shadow-md shadow-purple-700/20 transition-all cursor-pointer"
            >
              <span>Continuer</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmAndPay}
              disabled={processingOrder}
              className="flex-1 min-h-[44px] py-3 px-3 sm:px-4 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 sm:gap-2 shadow-md shadow-purple-700/20 transition-all disabled:opacity-50 cursor-pointer text-center"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">
                {processingOrder
                  ? 'Préparation Wave...'
                  : `Payer Wave • ${totalAmount.toLocaleString('fr-FR')} FCFA`}
              </span>
              <span className="hidden sm:inline">
                {processingOrder
                  ? 'Préparation du paiement Wave...'
                  : `Confirmer et afficher le lien Wave • ${totalAmount.toLocaleString('fr-FR')} FCFA`}
              </span>
            </button>
          )}
        </div>
        )
      }
    >
      {waveManualSession ? (
        <div className="space-y-3">
          {!waveProofSubmitted && (
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-purple-700 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Retour à l&apos;étape précédente (modifier livraison ou numéro)</span>
            </button>
          )}
          <WaveManualPaymentPanel
            orderId={waveManualSession.orderId}
            orderNumber={waveManualSession.orderNumber}
            amount={waveManualSession.amount}
            defaultPhone={paymentPhone || deliveryPhone}
            merchantName={waveManualSession.merchantName}
            merchantPhone={waveManualSession.merchantPhone}
            instructionsText={waveManualSession.instructionsText}
            paymentLink={waveManualSession.paymentLink}
            waveLinkAvailable={waveManualSession.waveLinkAvailable}
            onProofSubmitted={() => setWaveProofSubmitted(true)}
            onGoToOrder={() => {
              onClose();
              navigate(`/orders/${waveManualSession.orderId}`);
            }}
          />
        </div>
      ) : (
      <div className="space-y-4">
        {/* Retour rapide + Indicateur des 3 étapes cliquables */}
        {stepIndex > 0 && (
          <button
            type="button"
            onClick={handleBack}
            disabled={processingOrder}
            className="inline-flex items-center gap-1 text-xs font-bold text-gray-600 hover:text-purple-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Retour à l&apos;étape précédente ({CHECKOUT_STEPS[stepIndex - 1]?.label})</span>
          </button>
        )}
        <ol className="grid grid-cols-3 gap-1.5 sm:gap-2 text-[10px] sm:text-[11px]">
          {CHECKOUT_STEPS.map((s, idx) => {
            const isCurrent = idx === stepIndex;
            const isDone = idx < stepIndex;
            return (
              <li
                key={s.id}
                aria-current={isCurrent ? 'step' : undefined}
              >
                {isDone ? (
                  <button
                    type="button"
                    onClick={() => handleGoToStep(s.id)}
                    disabled={processingOrder}
                    className="w-full px-1.5 sm:px-2.5 py-1.5 rounded-xl text-center font-bold border bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300 transition-colors cursor-pointer inline-flex items-center justify-center gap-0.5 sm:gap-1 truncate"
                    title={`Revenir à l'étape ${s.label}`}
                  >
                    <ChevronLeft className="w-3 h-3 shrink-0" />
                    <span className="truncate">{idx + 1}. {s.label}</span>
                  </button>
                ) : (
                  <div
                    className={`px-1.5 sm:px-2.5 py-1.5 rounded-xl text-center font-bold border truncate ${
                      isCurrent
                        ? 'bg-purple-50 border-purple-300 text-purple-800'
                        : 'bg-gray-50 border-gray-200 text-gray-400'
                    }`}
                  >
                    {idx + 1}. {s.label}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {validationError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{validationError}</span>
          </div>
        )}

        {paymentError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-2">
            <div className="flex items-center gap-2 font-black">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{paymentError.title}</span>
            </div>
            <p className="text-rose-800 leading-relaxed">{paymentError.action}</p>
            {paymentError.canRetry && (
              <button
                type="button"
                onClick={handleConfirmAndPay}
                disabled={processingOrder}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Réessayer
              </button>
            )}
          </div>
        )}

        {step === 'DELIVERY' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDeliveryMode('HOME_DELIVERY')}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  deliveryMode === 'HOME_DELIVERY'
                    ? 'border-purple-700 bg-purple-50/50'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <Truck className="w-4 h-4 text-purple-700" />
                  {deliveryMode === 'HOME_DELIVERY' && (
                    <CheckCircle2 className="w-4 h-4 text-purple-700" />
                  )}
                </div>
                <p className="font-bold text-gray-900">Livraison à domicile</p>
                <p className="text-[11px] text-purple-700 font-black mt-1">+ 2 000 FCFA</p>
              </button>

              <button
                type="button"
                onClick={() => setDeliveryMode('DIRECT_HANDOVER')}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  deliveryMode === 'DIRECT_HANDOVER'
                    ? 'border-purple-700 bg-purple-50/50'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <Handshake className="w-4 h-4 text-emerald-700" />
                  {deliveryMode === 'DIRECT_HANDOVER' && (
                    <CheckCircle2 className="w-4 h-4 text-purple-700" />
                  )}
                </div>
                <p className="font-bold text-gray-900">Remise en main propre</p>
                <p className="text-[11px] text-emerald-700 font-black mt-1">Gratuit (0 FCFA)</p>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  Nom complet du destinataire *
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ex: Aminata Diop"
                    className="w-full pl-9 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-900 focus:outline-none focus:bg-white focus:border-purple-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  Téléphone pour le livreur *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={deliveryPhone}
                    onChange={(e) => setDeliveryPhone(e.target.value)}
                    placeholder="+221 77 000 00 00"
                    className="w-full pl-9 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-900 font-mono focus:outline-none focus:bg-white focus:border-purple-700"
                  />
                </div>
              </div>
            </div>

            {deliveryMode === 'HOME_DELIVERY' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">Ville *</label>
                    <input
                      type="text"
                      value={deliveryCity}
                      onChange={(e) => setDeliveryCity(e.target.value)}
                      placeholder="Dakar, Thiès..."
                      className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-900 focus:outline-none focus:bg-white focus:border-purple-700"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      Adresse / Quartier *
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Ex: Mermoz Pyrotechnie"
                        className="w-full pl-9 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-900 focus:outline-none focus:bg-white focus:border-purple-700"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-700 mb-1">
                    Instructions de livraison (facultatif)
                  </label>
                  <input
                    type="text"
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder="Ex: Appelez dès votre arrivée au rond-point"
                    className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-medium text-gray-800 focus:outline-none focus:bg-white focus:border-purple-700"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {step === 'PAYMENT' && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-2xl border-2 border-purple-600 bg-purple-50/60 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-black text-gray-900">Wave Business Sénégal</span>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
                    Lien direct Wave
                  </span>
                </div>
                <p className="text-[11px] text-gray-600 leading-relaxed">
                  À l&apos;étape suivante, un lien direct Wave (et un QR Code sur ordinateur) avec le montant exact s&apos;affichera dans cette fenêtre.
                </p>
              </div>
              <CheckCircle2 className="w-5 h-5 text-purple-700 shrink-0 mt-0.5" />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Votre numéro Wave *
              </label>
              <div className="relative">
                <Smartphone className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={paymentPhone}
                  onChange={(e) => setPaymentPhone(e.target.value)}
                  placeholder="Ex: +221 77 123 45 67"
                  className="w-full pl-9 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-900 font-mono focus:outline-none focus:bg-white focus:border-purple-700"
                />
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-purple-50/80 border border-purple-200 text-purple-900 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed">
                <strong>Garantie Séquestre :</strong> vos fonds restent bloqués jusqu'à la confirmation de réception de votre article.
              </p>
            </div>
          </div>
        )}

        {step === 'CONFIRMATION' && (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-2xl bg-gray-50 border border-gray-150 space-y-2.5">
              {effectiveProducts.length > 1 ? (
                <div className="space-y-2">
                  <p className="text-[11px] font-black text-gray-800">
                    Commande groupée ({effectiveProducts.length} articles)
                  </p>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                    {effectiveProducts.map((p) => {
                      const thumb =
                        p.primaryImage || (p.images && p.images[0]) || '/placeholder-product.svg';
                      return (
                        <div key={p.id} className="flex items-center gap-2.5">
                          <img
                            src={thumb}
                            alt={p.title}
                            className="w-9 h-9 rounded-lg object-cover shrink-0 border border-gray-200"
                          />
                          <span className="font-bold text-gray-900 truncate flex-1">{p.title}</span>
                          <span className="font-black text-purple-700 shrink-0">
                            {Number(p.price).toLocaleString('fr-FR')} FCFA
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="pt-1.5 border-t border-gray-200 text-[11px]">
                    <p className="text-gray-500">
                      {deliveryMode === 'HOME_DELIVERY'
                        ? `Livraison à domicile — ${deliveryAddress}, ${deliveryCity}`
                        : 'Remise en main propre'}
                    </p>
                    <p className="text-purple-700 font-bold">
                      {PAYMENT_METHOD_LABELS[selectedPaymentMethod]} • {paymentPhone || deliveryPhone}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <img
                    src={imageSrc}
                    alt={primaryProduct?.title || 'Article'}
                    className="w-14 h-14 rounded-xl object-cover shrink-0 border border-gray-200"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-gray-900 truncate">{primaryProduct?.title}</p>
                    <p className="text-[11px] text-gray-500">
                      {deliveryMode === 'HOME_DELIVERY'
                        ? `Livraison à domicile — ${deliveryAddress}, ${deliveryCity}`
                        : 'Remise en main propre'}
                    </p>
                    <p className="text-[11px] text-purple-700 font-bold">
                      {PAYMENT_METHOD_LABELS[selectedPaymentMethod]} • {paymentPhone || deliveryPhone}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2 pt-1 text-gray-600">
              <div className="flex justify-between">
                <span>{effectiveProducts.length > 1 ? `Sous-total (${effectiveProducts.length} articles) :` : "Prix de l'article :"}</span>
                <span className="font-bold text-gray-900">
                  {itemPrice.toLocaleString('fr-FR')} FCFA
                </span>
              </div>
              <div className="flex justify-between">
                <span>Frais de validation (1 %) :</span>
                <span className="font-bold text-purple-700">
                  + {validationFee.toLocaleString('fr-FR')} FCFA{' '}
                  <span className="text-[10px] font-normal text-gray-400">(estimation)</span>
                </span>
              </div>
              <div className="flex justify-between">
                <span>Frais de livraison :</span>
                <span className="font-bold text-gray-900">
                  {deliveryFee > 0 ? `+ ${deliveryFee.toLocaleString('fr-FR')} FCFA` : 'Gratuit (0 FCFA)'}
                </span>
              </div>
              <div className="pt-2.5 border-t border-gray-200 flex justify-between items-baseline">
                <div>
                  <span className="font-black text-gray-900 block">Total estimé sous séquestre</span>
                  <span className="text-[10px] text-gray-400">Estimation — confirmé par le serveur</span>
                </div>
                <span className="text-lg font-black text-purple-700">
                  {totalAmount.toLocaleString('fr-FR')} FCFA
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
      )}
    </Modal>
  );
};

export default CheckoutFlowModal;
