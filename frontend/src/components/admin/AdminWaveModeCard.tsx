import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  QrCode,
  ShieldCheck,
  Webhook,
  Zap,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { adminApi } from '../../services/adminService';

interface WaveModeState {
  activeMode: 'WAVE_MANUAL' | 'WAVE_API';
  apiKeyConfigured: boolean;
  webhookSecretConfigured: boolean;
  apiCheckoutReady: boolean;
  manualLinkConfigured: boolean;
  webhookEndpointPath: string;
  successUrl: string;
  errorUrl: string;
  updatedBy: string;
  updatedAt: string | null;
}

/**
 * Panneau Admin (Maintenance) permettant de basculer sans toucher le code entre :
 * - WAVE_MANUAL : QR Code + lien marchand + validation par le gestionnaire financier
 * - WAVE_API    : API Wave Business Checkout + Webhook signé (validation automatique 24h/24)
 */
export const AdminWaveModeCard: React.FC = () => {
  const { isAdmin } = useAuth();
  const [waveMode, setWaveMode] = useState<WaveModeState | null>(null);
  const [successUrl, setSuccessUrl] = useState('');
  const [errorUrl, setErrorUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    adminApi
      .getWaveMode()
      .then((res) => {
        if (cancelled || !res.data?.data) return;
        const d = res.data.data;
        setWaveMode(d);
        setSuccessUrl(d.successUrl || '');
        setErrorUrl(d.errorUrl || '');
      })
      .catch(() => {
        if (!cancelled) setError('Impossible de charger la configuration du mode Wave.');
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  if (!isAdmin || !waveMode) return null;

  const isApiActive = waveMode.activeMode === 'WAVE_API';
  const fullWebhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${waveMode.webhookEndpointPath}`
      : waveMode.webhookEndpointPath;

  const handleSwitchMode = async (targetMode: 'WAVE_MANUAL' | 'WAVE_API') => {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await adminApi.updateWaveMode({
        wavePaymentMode: targetMode,
        successUrl: successUrl.trim() || undefined,
        errorUrl: errorUrl.trim() || undefined,
      });
      if (res.data?.data) {
        setWaveMode(res.data.data);
        setSuccessUrl(res.data.data.successUrl || '');
        setErrorUrl(res.data.data.errorUrl || '');
        setFeedback(
          targetMode === 'WAVE_API'
            ? 'Mode API Wave Checkout + Webhook activé : les paiements sont désormais validés automatiquement 24h/24.'
            : 'Mode Wave Manuel (QR Code + vérification Finance) activé.'
        );
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Impossible de modifier le mode Wave.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveUrls = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleSwitchMode(waveMode.activeMode);
  };

  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(fullWebhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 1800);
    } catch {
      // Ignorer
    }
  };

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-cyan-200 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-700 flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-black text-sm text-gray-900">
              Mode Paiement Wave (Manuel ↔ API Checkout + Webhook)
            </h3>
            <p className="text-[11px] text-gray-500">
              Basculez en 1 clic vers la validation automatique 24h/24 sans toucher le code.
            </p>
          </div>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-[11px] font-black ${
            isApiActive
              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
              : 'bg-cyan-100 text-cyan-900 border border-cyan-200'
          }`}
        >
          {isApiActive ? 'Actif : API Wave Auto (24h/24)' : 'Actif : Wave Manuel (QR Code)'}
        </span>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Sélecteur 2 cartes : Manuel vs API Auto */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <button
          type="button"
          disabled={saving}
          onClick={() => handleSwitchMode('WAVE_MANUAL')}
          className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer disabled:opacity-60 ${
            !isApiActive
              ? 'border-cyan-600 bg-cyan-50/50'
              : 'border-gray-200 hover:border-gray-300 bg-white'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="inline-flex items-center gap-1.5 font-black text-gray-900">
              <QrCode className="w-4 h-4 text-cyan-700" />
              <span>Wave Manuel (QR Code + Lien)</span>
            </span>
            {!isApiActive && <CheckCircle2 className="w-4 h-4 text-cyan-700 shrink-0" />}
          </div>
          <p className="text-[11px] text-gray-600 leading-relaxed">
            Le client scanne le QR Code ou ouvre le lien marchand, saisit sa référence Wave, et le gestionnaire valide dans <code>/finance</code>.
          </p>
        </button>

        <button
          type="button"
          disabled={saving || !waveMode.apiCheckoutReady}
          onClick={() => handleSwitchMode('WAVE_API')}
          className={`p-3.5 rounded-2xl border-2 text-left transition-all disabled:opacity-60 ${
            waveMode.apiCheckoutReady ? 'cursor-pointer' : 'cursor-not-allowed'
          } ${
            isApiActive
              ? 'border-emerald-600 bg-emerald-50/50'
              : 'border-gray-200 hover:border-emerald-300 bg-white'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="inline-flex items-center gap-1.5 font-black text-gray-900">
              <Zap className="w-4 h-4 text-emerald-600" />
              <span>API Wave Checkout + Webhook (Auto 24h/24)</span>
            </span>
            {isApiActive && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
          </div>
          <p className="text-[11px] text-gray-600 leading-relaxed">
            Aucune capture ni référence à saisir : Wave notifie votre serveur par webhook signé et valide la commande en 2 secondes, 24h/24.
          </p>
        </button>
      </div>

      {/* Prérequis API & URL Webhook */}
      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-black text-gray-700">
            <KeyRound className="w-3.5 h-3.5 text-purple-700" />
            <span>État des clés serveur (.env) :</span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              waveMode.apiKeyConfigured
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-900'
            }`}
          >
            WAVE_API_KEY : {waveMode.apiKeyConfigured ? 'Configurée ✓' : 'À ajouter dans backend/.env'}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              waveMode.webhookSecretConfigured
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-900'
            }`}
          >
            WAVE_WEBHOOK_SECRET : {waveMode.webhookSecretConfigured ? 'Configuré ✓' : 'À ajouter dans backend/.env'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-gray-200">
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-gray-500 uppercase flex items-center gap-1">
              <Webhook className="w-3 h-3 text-cyan-700" />
              <span>URL Webhook à déclarer dans Wave Business</span>
            </span>
            <p className="font-mono font-bold text-[11px] text-gray-900 truncate">{fullWebhookUrl}</p>
          </div>
          <button
            type="button"
            onClick={copyWebhook}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-800 text-[11px] font-bold cursor-pointer shrink-0"
          >
            {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedWebhook ? 'Copié' : 'Copier'}</span>
          </button>
        </div>

        <form onSubmit={handleSaveUrls} className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
          <div>
            <label className="block text-[10px] font-bold text-gray-600 mb-1">
              URL de retour après paiement réussi (success_url)
            </label>
            <input
              type="url"
              value={successUrl}
              onChange={(e) => setSuccessUrl(e.target.value)}
              placeholder="https://votre-domaine.com/payment/success"
              className="w-full px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-mono text-gray-900 focus:outline-none focus:border-purple-600"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-600 mb-1">
              URL de retour en cas d&apos;annulation (error_url)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={errorUrl}
                onChange={(e) => setErrorUrl(e.target.value)}
                placeholder="https://votre-domaine.com/payment/cancel"
                className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-mono text-gray-900 focus:outline-none focus:border-purple-600"
              />
              <button
                type="submit"
                disabled={saving}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 shrink-0"
              >
                {saving ? '...' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </form>

        <p className="text-[10px] text-gray-500 flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-purple-700 shrink-0" />
          <span>
            Les clés secrètes restent dans <code>backend/.env</code> (jamais exposées au navigateur). Une fois les 2 clés ajoutées et le backend redémarré, cliquez sur <strong>API Wave Checkout + Webhook</strong> ci-dessus pour basculer instantanément.
          </span>
        </p>
      </div>
    </div>
  );
};
