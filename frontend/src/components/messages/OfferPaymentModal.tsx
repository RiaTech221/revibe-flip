/**
 * Composant Messagerie & Négociation : OfferPaymentModal
 * 
 * Gère les échanges de chat, propositions d'offres et modales associées (OfferPaymentModal).
 */

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CreditCard, ShieldCheck, Phone, CheckCircle2 } from 'lucide-react';
import { ChatOffer, PaymentMethod } from '../../types';
import { PaymentInitiationResponse } from '../../services/api';
import { Modal } from '../common/Modal';
import { WaveManualPaymentPanel } from '../checkout/WaveManualPaymentPanel';

interface OfferPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  offer: ChatOffer | null;
  paymentMethod: PaymentMethod;
  setPaymentMethod: (pm: PaymentMethod) => void;
  paymentPhone: string;
  setPaymentPhone: (phone: string) => void;
  paymentLoading: boolean;
  paymentSuccess: boolean;
  paymentError: string | null;
  waveManualSession?: PaymentInitiationResponse | null;
  onSubmit: (e: React.FormEvent) => void;
  formatPrice: (amount: number) => string;
  paymentDisabled?: boolean;
}

export const OfferPaymentModal: React.FC<OfferPaymentModalProps> = ({
  isOpen,
  onClose,
  offer,
  paymentMethod,
  setPaymentMethod,
  paymentPhone,
  setPaymentPhone,
  paymentLoading,
  paymentSuccess,
  paymentError,
  waveManualSession,
  onSubmit,
  formatPrice,
  paymentDisabled = false,
}) => {
  const navigate = useNavigate();
  if (!offer) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={waveManualSession ? `Paiement Wave — ${waveManualSession.orderNumber}` : 'Paiement sous Séquestre Certifié'}
      subtitle={waveManualSession ? 'Transférez le montant exact puis saisissez votre référence Wave.' : "Réglez l'offre acceptée en toute sécurité sans quitter la discussion."}
      icon={<CreditCard className="w-4 h-4" />}
      maxWidthClassName="max-w-md"
    >
        {waveManualSession ? (
          <WaveManualPaymentPanel
            orderId={waveManualSession.orderId}
            orderNumber={waveManualSession.orderNumber}
            amount={waveManualSession.amount}
            defaultPhone={paymentPhone}
            merchantName={waveManualSession.merchantName}
            merchantPhone={waveManualSession.merchantPhone}
            instructionsText={waveManualSession.instructionsText}
            paymentLink={waveManualSession.paymentLink}
            waveLinkAvailable={waveManualSession.waveLinkAvailable}
            onGoToOrder={() => {
              onClose();
              navigate(`/orders/${waveManualSession.orderId}`);
            }}
          />
        ) : paymentSuccess ? (
          <div className="py-6 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h4 className="text-sm font-black text-gray-900">
              Paiement Séquestre Validé avec Succès !
            </h4>
            <p className="text-xs text-gray-500 max-w-xs mx-auto">
              Vos fonds ({formatPrice(offer.totalAmount)}) sont bloqués en toute sécurité. Le vendeur a été notifié pour préparer et expédier votre commande.
            </p>
            <div className="pt-2">
              <button
                onClick={onClose}
                className="w-full py-3 rounded-2xl bg-purple-700 text-white font-bold text-xs"
              >
                Retour à la discussion
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4 text-xs">
            {paymentDisabled && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 font-bold"
              >
                Les paiements sont temporairement indisponibles. Veuillez réessayer plus tard.
              </div>
            )}
            {paymentError && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-bold">
                {paymentError}
              </div>
            )}

            <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200 space-y-2">
              <div className="flex items-center justify-between text-purple-900">
                <span>Prix convenu :</span>
                <span className="font-bold">{formatPrice(offer.agreedPrice)}</span>
              </div>
              <div className="flex items-center justify-between text-purple-900">
                <span>Frais de validation (1 %) :</span>
                <span className="font-bold">+ {formatPrice(offer.validationFee)}</span>
              </div>
              <div className="flex items-center justify-between text-purple-900">
                <span>Frais de livraison :</span>
                <span className="font-bold">
                  {offer.deliveryFee > 0 ? `+ ${formatPrice(offer.deliveryFee)}` : 'Gratuit (0 FCFA)'}
                </span>
              </div>
              <div className="pt-2 border-t border-purple-200 flex items-center justify-between">
                <span className="text-purple-900 font-bold">Total à payer :</span>
                <span className="text-base font-black text-purple-700">
                  {formatPrice(offer.totalAmount)}
                </span>
              </div>
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1.5">
                Passerelle Mobile Money locale *
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('WAVE')}
                  className={`p-3 rounded-xl border flex items-center gap-2 font-bold transition-all ${
                    paymentMethod === 'WAVE'
                      ? 'border-purple-600 bg-purple-50 text-purple-900'
                      : 'border-gray-200 text-gray-600'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full bg-cyan-400"></span>
                  <span>Wave Sénégal</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('ORANGE_MONEY')}
                  className={`p-3 rounded-xl border flex items-center gap-2 font-bold transition-all ${
                    paymentMethod === 'ORANGE_MONEY'
                      ? 'border-purple-600 bg-purple-50 text-purple-900'
                      : 'border-gray-200 text-gray-600'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full bg-amber-500"></span>
                  <span>Orange Money</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">
                Numéro de téléphone payeur *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                <input
                  type="tel"
                  required
                  placeholder="+221 77 000 00 00"
                  value={paymentPhone}
                  onChange={(e) => setPaymentPhone(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 font-medium"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-start gap-2 text-[11px] text-gray-600">
              <ShieldCheck className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
              <span>
                <strong>Garantie Séquestre :</strong> L'argent ne sera crédité au vendeur qu'après confirmation de votre part à la livraison.
              </span>
            </div>

            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 rounded-2xl bg-gray-100 text-gray-700 font-bold hover:bg-gray-200"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={paymentDisabled || paymentLoading}
                className="flex-1 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-md shadow-emerald-600/20 disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <CreditCard className="w-4 h-4" />
                <span>{paymentLoading ? 'Paiement...' : 'Payer maintenant'}</span>
              </button>
            </div>
          </form>
        )}
    </Modal>
  );
};
