import React, { useState } from 'react';
import { Phone, Lock, ShieldCheck, CreditCard } from 'lucide-react';
import { PaymentMethod } from '../../types';
import { contactUnlockApi } from '../../services/api';
import { Modal } from './Modal';
import { isAllowedPayTechUrl } from '../../utils/payTechUrl';
import { describePaymentError, extractPaymentErrorInput } from '../../utils/paymentErrorMessages';

interface SellerPhoneUnlockModalProps {
  isOpen: boolean;
  onClose: () => void;
  sellerId: number;
  sellerName?: string;
  productId?: number;
  conversationId?: number;
  feeAmount?: number;
  defaultPhone?: string;
  returnPath?: string;
  onUnlocked: (sellerPhone: string) => void;
}

export const PENDING_CONTACT_UNLOCK_KEY = 'revibe_pending_contact_unlock';

export const SellerPhoneUnlockModal: React.FC<SellerPhoneUnlockModalProps> = ({
  isOpen,
  onClose,
  sellerId,
  sellerName,
  productId,
  conversationId,
  feeAmount = 500,
  defaultPhone = '',
  returnPath,
  onUnlocked,
}) => {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('WAVE');
  const [phoneNumber, setPhoneNumber] = useState(defaultPhone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formattedFee = `${new Intl.NumberFormat('fr-FR').format(feeAmount)} FCFA`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber.trim()) {
      setError('Veuillez saisir votre numéro Mobile Money.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await contactUnlockApi.initiate({
        sellerId,
        productId,
        conversationId,
        paymentMethod,
        phoneNumber: phoneNumber.trim(),
      });
      const data = res.data?.data;
      if (data?.alreadyUnlocked && data.sellerPhone) {
        onUnlocked(data.sellerPhone);
        onClose();
        return;
      }
      if (!isAllowedPayTechUrl(data?.redirectUrl)) {
        const desc = describePaymentError({});
        setError(`${desc.title} ${desc.action}`);
        return;
      }

      try {
        sessionStorage.setItem(
          PENDING_CONTACT_UNLOCK_KEY,
          JSON.stringify({
            reference: data.reference,
            sellerId,
            sellerName: sellerName || 'Vendeur',
            returnPath: returnPath || `${window.location.pathname}${window.location.search}`,
          })
        );
      } catch {
        // Ignore storage error
      }

      window.location.href = data.redirectUrl!;
    } catch (err: any) {
      const desc = describePaymentError(extractPaymentErrorInput(err));
      setError(`${desc.title} ${desc.action}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Débloquer le numéro du vendeur"
      subtitle={
        sellerName
          ? `Accès direct au numéro de téléphone de ${sellerName}`
          : 'Accès direct au numéro de téléphone du vendeur'
      }
      icon={<Lock className="w-4 h-4" />}
      maxWidthClassName="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200 flex items-center justify-between">
          <div>
            <p className="font-bold text-purple-900">Frais d&apos;accès aux coordonnées</p>
            <p className="text-[11px] text-purple-700 mt-0.5">
              Paiement unique pour voir le numéro de ce vendeur.
            </p>
          </div>
          <span className="text-base font-black text-purple-700 shrink-0">{formattedFee}</span>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
            {error}
          </div>
        )}

        <div>
          <label className="block font-bold text-gray-700 mb-1.5">Moyen de paiement Mobile Money *</label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'WAVE' as PaymentMethod, label: 'Wave', dot: 'bg-cyan-400' },
                { id: 'ORANGE_MONEY' as PaymentMethod, label: 'Orange Money', dot: 'bg-amber-500' },
                { id: 'FREE_MONEY' as PaymentMethod, label: 'Free Money', dot: 'bg-rose-500' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPaymentMethod(m.id)}
                className={`p-2.5 rounded-xl border flex items-center justify-center gap-1.5 font-bold transition-all cursor-pointer ${
                  paymentMethod === m.id
                    ? 'border-purple-600 bg-purple-50 text-purple-900'
                    : 'border-gray-200 text-gray-600 hover:border-purple-200'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${m.dot} shrink-0`} />
                <span className="truncate">{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="unlock-payer-phone" className="block font-bold text-gray-700 mb-1">
            Numéro de téléphone payeur *
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
            <input
              id="unlock-payer-phone"
              type="tel"
              required
              placeholder="+221 77 000 00 00"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 font-medium focus:outline-none focus:ring-2 focus:ring-purple-600"
            />
          </div>
        </div>

        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-start gap-2 text-[11px] text-gray-600">
          <ShieldCheck className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
          <span>
            Le numéro du vendeur est affiché immédiatement après confirmation du paiement de{' '}
            <strong>{formattedFee}</strong> via PayTech.
          </span>
        </div>

        <div className="pt-1 flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex-1 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black shadow-md shadow-purple-700/20 disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            <span>{loading ? 'Redirection...' : `Payer ${formattedFee}`}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
