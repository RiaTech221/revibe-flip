import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  Check,
  Upload,
  Clock,
  ShieldCheck,
  AlertCircle,
  Smartphone,
  FileImage,
  ExternalLink,
  QrCode,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { paymentApi, uploadApi } from '../../services/api';
import { Payment, WavePaymentConfig } from '../../types';
import { formatImageUrl } from '../../utils/imageUrl';
import { isAllowedWavePaymentUrl, normalizeWaveMerchantPhone } from '../../utils/wavePaymentUrl';

interface WaveManualPaymentPanelProps {
  orderId: number;
  orderNumber: string;
  amount: number;
  defaultPhone?: string;
  merchantName?: string;
  merchantPhone?: string;
  instructionsText?: string;
  paymentLink?: string | null;
  waveLinkAvailable?: boolean;
  existingPayment?: Payment | null;
  onProofSubmitted?: (payment: Payment) => void;
  onGoToOrder?: () => void;
}

export const WaveManualPaymentPanel: React.FC<WaveManualPaymentPanelProps> = ({
  orderId,
  orderNumber,
  amount,
  defaultPhone = '',
  merchantName: initialMerchantName,
  merchantPhone: initialMerchantPhone,
  instructionsText: initialInstructions,
  paymentLink: initialPaymentLink,
  existingPayment,
  onProofSubmitted,
  onGoToOrder,
}) => {
  const [config, setConfig] = useState<WavePaymentConfig | null>(null);
  const [waveRef, setWaveRef] = useState(existingPayment?.waveTransactionReference || '');
  const [payerPhone, setPayerPhone] = useState(existingPayment?.payerPhoneNumber || defaultPhone);
  const [buyerNotes, setBuyerNotes] = useState('');
  const [proofUrl, setProofUrl] = useState(existingPayment?.proofImageUrl || '');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedPayment, setSubmittedPayment] = useState<Payment | null>(
    existingPayment &&
      (existingPayment.status === 'PENDING_VERIFICATION' || existingPayment.status === 'FUNDS_VERIFIED')
      ? existingPayment
      : null
  );
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'phone' | 'ref' | 'amount' | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);
  const [showOptionalFields, setShowOptionalFields] = useState(Boolean(existingPayment?.proofImageUrl));

  useEffect(() => {
    if (!initialMerchantPhone || !initialInstructions || !initialPaymentLink) {
      paymentApi
        .getWaveConfig({ amount, orderNumber })
        .then((res) => {
          if (res.data?.data) setConfig(res.data.data);
        })
        .catch(() => {});
    }
  }, [amount, orderNumber, initialMerchantPhone, initialInstructions, initialPaymentLink]);

  const merchantName = initialMerchantName || config?.merchantName || 'ReVibe FliP Wave Business';
  const merchantPhone = normalizeWaveMerchantPhone(initialMerchantPhone) || normalizeWaveMerchantPhone(config?.merchantPhone);
  const rawPaymentLink = initialPaymentLink ?? config?.paymentLink ?? null;
  const resolvedPaymentLink = isAllowedWavePaymentUrl(rawPaymentLink) ? rawPaymentLink!.trim() : null;
  const instructions =
    initialInstructions ||
    config?.instructions ||
    'Payez le montant exact via le bouton ou le QR Code Wave ci-dessous, puis cliquez sur « J’ai effectué le paiement » pour lancer la vérification rapide.';

  useEffect(() => {
    let cancelled = false;
    if (!resolvedPaymentLink) {
      setQrCodeDataUrl(null);
      return;
    }
    QRCode.toDataURL(resolvedPaymentLink, {
      width: 176,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrCodeDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrCodeDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [resolvedPaymentLink]);

  const copyValue = async (val: string, field: 'phone' | 'ref' | 'amount') => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    setError(null);
    try {
      const res = await uploadApi.uploadFile(file, 'payments');
      if (res.data?.data) {
        setProofUrl(res.data.data);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || "Impossible d'envoyer la capture justificative.");
    } finally {
      setUploadingProof(false);
    }
  };

  const normalizedWaveRef = waveRef.trim().replace(/\s+/g, '').toUpperCase();
  const isWaveRefValid =
    normalizedWaveRef.length === 0 || /^[A-Z0-9\-_./]{6,120}$/.test(normalizedWaveRef);
  const cleanPayerPhone = payerPhone.trim();
  const canSubmit = Boolean(cleanPayerPhone || normalizedWaveRef) && isWaveRefValid;

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanPayerPhone && !normalizedWaveRef) {
      setError('Indiquez votre numéro Wave utilisé pour payer (ou votre référence Wave).');
      return;
    }
    if (!isWaveRefValid) {
      setError('Si vous renseignez une référence Wave, elle doit contenir au moins 6 caractères (lettres et chiffres).');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await paymentApi.submitWaveProof(orderId, {
        waveTransactionReference: normalizedWaveRef || undefined,
        proofImageUrl: proofUrl || undefined,
        payerPhoneNumber: cleanPayerPhone || undefined,
        buyerNotes: buyerNotes.trim() || undefined,
      });
      if (res.data?.data) {
        setSubmittedPayment(res.data.data);
        onProofSubmitted?.(res.data.data);
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          "Une erreur est survenue lors de l'envoi de votre confirmation de paiement."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (
    submittedPayment &&
    (submittedPayment.status === 'PENDING_VERIFICATION' || submittedPayment.status === 'FUNDS_VERIFIED')
  ) {
    const isFundsVerified = submittedPayment.status === 'FUNDS_VERIFIED';
    return (
      <div className="space-y-4 text-xs">
        <div
          className={`p-5 rounded-2xl border space-y-2.5 text-center ${
            isFundsVerified
              ? 'bg-purple-50 border-purple-200 text-purple-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto ${
              isFundsVerified ? 'bg-purple-100 text-purple-700' : 'bg-amber-100 text-amber-700'
            }`}
          >
            <Clock className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-black">
            {isFundsVerified
              ? 'Fonds Wave constatés — Validation finale en cours'
              : 'Vous avez payé cet article — Vérification en cours'}
          </h4>
          <p className={`${isFundsVerified ? 'text-purple-900' : 'text-amber-900'} leading-relaxed max-w-md mx-auto`}>
            Votre déclaration de paiement de <strong>{amount.toLocaleString('fr-FR')} FCFA</strong>{' '}
            {submittedPayment.waveTransactionReference ? (
              <>
                (réf. <strong className="font-mono">{submittedPayment.waveTransactionReference}</strong>)
              </>
            ) : submittedPayment.payerPhoneNumber ? (
              <>
                (depuis le <strong className="font-mono">{submittedPayment.payerPhoneNumber}</strong>)
              </>
            ) : null}{' '}
            pour la commande <strong className="font-mono">{orderNumber}</strong>{' '}
            {isFundsVerified
              ? 'a bien été constatée sur Wave Business. La validation définitive prend encore un instant ; vous pourrez suivre votre commande dès confirmation.'
              : 'a bien été envoyée. L’administrateur vérifie la réception sur Wave Business : dès validation, vous recevrez une notification et le vendeur préparera votre commande.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 text-[10px] font-bold">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
              <CheckCircle2 className="w-3 h-3" /> 1. Paiement envoyé
            </span>
            <span className="text-slate-400">→</span>
            <span
              className={`px-2.5 py-1 rounded-full ${
                isFundsVerified ? 'bg-purple-200 text-purple-950' : 'bg-amber-200 text-amber-950'
              }`}
            >
              2. Vérification équipe finance
            </span>
            <span className="text-slate-400">→</span>
            <span className="px-2.5 py-1 rounded-full bg-white text-slate-500 border border-slate-200">
              3. Suivi de commande
            </span>
          </div>
          <p className={`text-[11px] ${isFundsVerified ? 'text-purple-800' : 'text-amber-800'}`}>
            Votre article est réservé pendant la vérification ; aucune autre personne ne peut l&apos;acheter entre-temps.
          </p>
        </div>

        {onGoToOrder && (
          <button
            type="button"
            onClick={onGoToOrder}
            className="w-full py-3 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-black text-xs cursor-pointer"
          >
            Suivre ma commande
          </button>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmitProof} className="space-y-4 text-xs">
      <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200 text-slate-900 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-purple-900 font-black">
            <Smartphone className="w-4 h-4 text-purple-700 shrink-0" />
            <span>1. Payer {amount.toLocaleString('fr-FR')} FCFA avec Wave</span>
          </div>
          <span className="text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
            Wave Business
          </span>
        </div>

        {resolvedPaymentLink ? (
          <div className="flex flex-col sm:flex-row items-center gap-3.5 p-3 rounded-xl bg-white border border-purple-100">
            {qrCodeDataUrl ? (
              <div className="hidden sm:flex shrink-0 flex-col items-center gap-1">
                <img
                  src={qrCodeDataUrl}
                  alt={`QR Code Wave Business pour la commande ${orderNumber}`}
                  className="w-36 h-36 rounded-xl border border-slate-200 bg-white p-1"
                />
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500">
                  <QrCode className="w-3 h-3 text-purple-700" />
                  <span>Scannez sans quitter cette page</span>
                </span>
              </div>
            ) : null}

            <div className="flex-1 w-full space-y-2.5">
              <p className="text-[11px] text-slate-700 leading-relaxed">
                <span className="sm:hidden">
                  Touchez le bouton ci-dessous pour ouvrir Wave avec le montant exact prérempli.
                </span>
                <span className="hidden sm:inline">
                  Scannez ce QR Code avec votre téléphone ou cliquez ci-dessous pour ouvrir directement Wave avec le montant exact prérempli.
                </span>
              </p>
              <a
                href={resolvedPaymentLink}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[46px] sm:min-h-0 py-3.5 sm:py-2.5 px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black text-sm sm:text-xs flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>Ouvrir Wave ({amount.toLocaleString('fr-FR')} FCFA)</span>
              </a>
              <div className="grid grid-cols-1 gap-1.5 pt-0.5 text-[11px]">
                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-slate-500">Réf. commande : <strong className="font-mono text-purple-700">{orderNumber}</strong></span>
                  <button
                    type="button"
                    onClick={() => copyValue(orderNumber, 'ref')}
                    className="p-1 rounded-md hover:bg-purple-100 text-purple-700 cursor-pointer"
                    title="Copier la référence commande"
                  >
                    {copiedField === 'ref' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                {merchantPhone && (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100">
                    <span className="text-slate-500 truncate">
                      Marchand : <strong className="font-mono text-purple-800">{merchantPhone}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => copyValue(merchantPhone, 'phone')}
                      className="p-1 rounded-md hover:bg-purple-100 text-purple-800 cursor-pointer"
                      title="Copier le numéro Wave"
                    >
                      {copiedField === 'phone' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            <p className="text-[11px] text-slate-700 leading-relaxed">{instructions}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div className="p-2.5 rounded-xl bg-white border border-purple-100 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold text-slate-500 uppercase">Compte Wave Marchand</span>
                  <span className="font-black text-slate-900 block truncate">{merchantName}</span>
                  <span className="font-mono font-black text-purple-800">
                    {merchantPhone || 'Numéro en cours de configuration'}
                  </span>
                </div>
                {merchantPhone && (
                  <button
                    type="button"
                    onClick={() => copyValue(merchantPhone, 'phone')}
                    className="p-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 shrink-0 cursor-pointer"
                    title="Copier le numéro Wave"
                  >
                    {copiedField === 'phone' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              <div className="p-2.5 rounded-xl bg-white border border-purple-100 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold text-slate-500 uppercase">Référence commande unique</span>
                  <span className="font-mono font-black text-purple-700 text-sm block truncate">{orderNumber}</span>
                  <span className="text-[11px] font-bold text-slate-700">{amount.toLocaleString('fr-FR')} FCFA</span>
                </div>
                <button
                  type="button"
                  onClick={() => copyValue(orderNumber, 'ref')}
                  className="p-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 shrink-0 cursor-pointer"
                  title="Copier la référence commande"
                >
                  {copiedField === 'ref' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
              Le lien direct Wave Business n&apos;est pas encore chargé par le serveur. Vous pouvez régler par transfert Wave vers le numéro marchand ci-dessus, ou redémarrer le backend après configuration de <code>WAVE_PAYMENT_LINK</code>.
            </div>
          </>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-2 p-4 rounded-2xl bg-purple-50/60 border border-purple-200">
        <div className="flex items-center justify-between gap-2">
          <label className="block font-black text-gray-900">
            2. Confirmer votre paiement en 1 clic
          </label>
          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
            Rapide
          </span>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-gray-700 mb-1">
            Numéro Wave utilisé pour payer
          </label>
          <input
            type="tel"
            required={!normalizedWaveRef}
            value={payerPhone}
            onChange={(e) => {
              setPayerPhone(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Ex. +221 77 123 45 67"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-purple-200 font-mono font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
          />
          <p className="text-[11px] text-gray-500 mt-1">
            Pré-rempli avec votre numéro. Modifiez-le uniquement si vous avez payé depuis le téléphone d&apos;un proche.
          </p>
        </div>

        <button
          type="submit"
          disabled={submitting || uploadingProof || !canSubmit}
          className="w-full min-h-[48px] py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md shadow-emerald-600/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer transition-colors mt-2"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>
            {submitting
              ? 'Envoi de votre confirmation...'
              : `J'ai effectué le paiement (${amount.toLocaleString('fr-FR')} FCFA)`}
          </span>
        </button>
      </div>

      <div>
        <button
          type="button"
          onClick={() => setShowOptionalFields((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-[11px] font-bold text-gray-500 hover:text-purple-700 transition-colors cursor-pointer"
        >
          {showOptionalFields ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>
            {showOptionalFields
              ? 'Masquer les options facultatives'
              : 'Options facultatives (ID de transaction Wave, capture d’écran, note)'}
          </span>
        </button>

        {showOptionalFields && (
          <div className="mt-3 space-y-3 p-3 rounded-xl bg-gray-50/80 border border-gray-200">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-gray-700 mb-1">ID de transaction Wave (facultatif)</label>
                <input
                  type="text"
                  value={waveRef}
                  onChange={(e) => {
                    setWaveRef(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Ex. T241215WAVE88912"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-gray-200 font-mono uppercase text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Capture d&apos;écran (facultatif)</label>
                <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white border border-dashed border-gray-300 hover:border-purple-500 hover:bg-purple-50/40 cursor-pointer font-bold text-gray-700 transition-colors">
                  <Upload className="w-4 h-4 text-purple-700" />
                  <span>{uploadingProof ? 'Téléversement...' : proofUrl ? 'Remplacer' : 'Joindre'}</span>
                  <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" disabled={uploadingProof} />
                </label>
              </div>
            </div>

            {proofUrl && (
              <div className="flex items-center gap-3 p-2 rounded-xl bg-purple-50/60 border border-purple-200">
                <img
                  src={formatImageUrl(proofUrl)}
                  alt="Justificatif Wave"
                  className="w-10 h-10 rounded-lg object-cover border border-purple-200 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-purple-900 flex items-center gap-1">
                    <FileImage className="w-3.5 h-3.5" />
                    <span>Justificatif joint</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProofUrl('')}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Retirer
                </button>
              </div>
            )}

            <div>
              <label className="block font-bold text-gray-700 mb-1">Précision facultative</label>
              <input
                type="text"
                value={buyerNotes}
                onChange={(e) => setBuyerNotes(e.target.value)}
                placeholder="Ex. Payé depuis le compte Wave de..."
                className="w-full px-3 py-2 rounded-xl bg-white border border-gray-200 font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
            </div>
          </div>
        )}
      </div>

      <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 flex items-start gap-2 text-[11px] text-gray-600">
        <ShieldCheck className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
        <span>
          Séquestre protégé : votre paiement est vérifié sur Wave Business avant validation définitive de la commande.
        </span>
      </div>
    </form>
  );
};
