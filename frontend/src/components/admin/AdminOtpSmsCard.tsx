import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageSquareCode,
  CheckCircle2,
  AlertTriangle,
  Send,
  Save,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { OtpSmsConfig, SmsProviderType } from '../../types';
import { adminApi } from '../../services/adminService';
import { usePlatformStatus } from '../../context/PlatformStatusContext';
import { parsePlatformStatus } from '../../utils/platformStatus';

interface AdminOtpSmsCardProps {
  onConfigUpdated?: () => void;
}

export const AdminOtpSmsCard: React.FC<AdminOtpSmsCardProps> = ({ onConfigUpdated }) => {
  const { status: platformStatus, setStatus: setGlobalPlatformStatus } = usePlatformStatus();
  const [registrationOtpEnabled, setRegistrationOtpEnabled] = useState<boolean>(
    platformStatus.registrationOtpEnabled
  );
  const [togglingRegistrationOtp, setTogglingRegistrationOtp] = useState(false);

  const [config, setConfig] = useState<OtpSmsConfig | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<SmsProviderType>('INTECH');

  // SMS de test
  const [testPhone, setTestPhone] = useState('');
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const [configRes, statusRes] = await Promise.all([
        adminApi.getOtpSmsConfig(),
        adminApi.getPlatformStatus(),
      ]);
      const data = configRes.data?.data;
      if (data) {
        setConfig(data);
        setSelectedProvider(data.activeProvider);
      }
      if (statusRes.data?.data) {
        const parsedStatus = parsePlatformStatus(statusRes.data.data);
        setRegistrationOtpEnabled(parsedStatus.registrationOtpEnabled);
        setGlobalPlatformStatus(parsedStatus);
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Impossible de charger la configuration OTP SMS.',
      });
    } finally {
      setLoading(false);
    }
  }, [setGlobalPlatformStatus]);

  const handleToggleRegistrationOtp = async () => {
    if (togglingRegistrationOtp) return;
    const nextValue = !registrationOtpEnabled;
    setTogglingRegistrationOtp(true);
    setFeedback(null);
    try {
      const res = await adminApi.updatePlatformStatus({ registrationOtpEnabled: nextValue });
      const updated = parsePlatformStatus(res.data?.data);
      setRegistrationOtpEnabled(updated.registrationOtpEnabled);
      setGlobalPlatformStatus(updated);
      setFeedback({
        type: 'success',
        message: updated.registrationOtpEnabled
          ? "Envoi du code OTP à l'inscription activé : chaque nouvel utilisateur devra vérifier son numéro par SMS."
          : "Envoi du code OTP à l'inscription désactivé : les nouveaux utilisateurs entrent directement sans vérification SMS.",
      });
      onConfigUpdated?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message:
          err?.response?.data?.message ||
          "Impossible de modifier l'interrupteur OTP à l'inscription.",
      });
    } finally {
      setTogglingRegistrationOtp(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await adminApi.updateOtpSmsConfig({
        activeProvider: selectedProvider,
      });

      const updated = res.data?.data;
      if (updated) {
        setConfig(updated);
        setSelectedProvider(updated.activeProvider);
      }

      setFeedback({
        type: 'success',
        message:
          res.data?.message ||
          `Configuration enregistrée. Fournisseur actif : ${updated?.activeProvider || selectedProvider}.`,
      });
      onConfigUpdated?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message:
          err?.response?.data?.message ||
          'Impossible de modifier le fournisseur OTP SMS. Vérifiez la configuration serveur.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestSms = async () => {
    if (!testPhone.trim()) {
      setTestResult({
        success: false,
        message: 'Veuillez saisir un numéro de téléphone pour envoyer le SMS de test.',
      });
      return;
    }

    setTesting(true);
    setTestResult(null);
    try {
      const res = await adminApi.sendTestOtpSms({
        provider: selectedProvider,
        phone: testPhone.trim(),
      });
      const result = res.data?.data;
      if (result) {
        setTestResult({ success: result.success, message: result.message });
      } else {
        setTestResult({ success: true, message: res.data?.message || 'SMS de test traité.' });
      }
      onConfigUpdated?.();
    } catch (err: any) {
      setTestResult({
        success: false,
        message:
          err?.response?.data?.message || "Échec de l'envoi du SMS de test.",
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
            <MessageSquareCode className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-gray-900">
              Configuration OTP SMS (INTECH / TWILIO)
            </h2>
            <p className="text-[11px] text-gray-500">
              Choisissez le fournisseur actif sans redéploiement. Les clés API sont gérées exclusivement côté serveur.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-bold text-gray-500">Fournisseur actif :</span>
          <span className="px-3 py-1 rounded-full bg-purple-700 text-white text-xs font-black">
            {loading ? '...' : config?.activeProvider || 'INTECH'}
          </span>
        </div>
      </div>

      <form onSubmit={handleSave} className="p-6 space-y-5 text-xs">
        {feedback && (
          <div
            role="status"
            className={`p-3.5 rounded-2xl border font-bold flex items-start gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* 0. INTERRUPTEUR OTP À L'INSCRIPTION */}
        <div
          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            registrationOtpEnabled
              ? 'bg-emerald-50/60 border-emerald-200'
              : 'bg-amber-50/70 border-amber-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                registrationOtpEnabled
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {registrationOtpEnabled ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <ShieldOff className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-black text-gray-900">
                Envoi du code OTP à l&apos;inscription
              </h3>
              <p className="text-[11px] text-gray-600 mt-0.5 leading-relaxed">
                {registrationOtpEnabled
                  ? "Activé : l'utilisateur reçoit un code SMS à 6 chiffres et doit vérifier son numéro avant d'entrer."
                  : "Désactivé : aucun code OTP SMS n'est envoyé et l'utilisateur entre directement après son inscription."}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={registrationOtpEnabled}
            disabled={loading || togglingRegistrationOtp}
            onClick={handleToggleRegistrationOtp}
            className={`px-4 py-2 rounded-xl text-xs font-black inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 shrink-0 ${
              registrationOtpEnabled
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                : 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
            }`}
          >
            {registrationOtpEnabled ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <ShieldOff className="w-4 h-4" />
            )}
            <span>
              {togglingRegistrationOtp
                ? 'Mise à jour...'
                : registrationOtpEnabled
                  ? 'OTP inscription : Activé'
                  : 'OTP inscription : Désactivé'}
            </span>
          </button>
        </div>

        {/* 1. SÉLECTION DU FOURNISSEUR */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setSelectedProvider('INTECH')}
            className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
              selectedProvider === 'INTECH'
                ? 'border-purple-600 bg-purple-50/60 shadow-xs'
                : 'border-gray-200 hover:border-purple-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-black text-gray-900">INTECH SMS</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  config?.intechConfigured
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {config?.intechConfigured ? 'Configuré (serveur)' : 'Variables serveur requises'}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">
              Passerelle locale Sénégal (configurée via variables d&apos;environnement).
            </p>
          </button>

          <button
            type="button"
            onClick={() => setSelectedProvider('TWILIO')}
            className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
              selectedProvider === 'TWILIO'
                ? 'border-purple-600 bg-purple-50/60 shadow-xs'
                : 'border-gray-200 hover:border-purple-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-black text-gray-900">TWILIO</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  config?.twilioConfigured
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {config?.twilioConfigured ? 'Configuré (serveur)' : 'Variables serveur requises'}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">
              API internationale Twilio (configurée via variables d&apos;environnement).
            </p>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-gray-400">
            {config?.updatedByName && (
              <span>
                Dernière modification par <strong>{config.updatedByName}</strong>
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="h-10 px-5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? 'Enregistrement...'
                : `Activer ${selectedProvider} et enregistrer`}
            </span>
          </button>
        </div>

        {/* 2. ENVOI D'UN SMS DE TEST */}
        <div className="pt-4 border-t border-gray-150 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1">
              <label className="block font-bold text-gray-700 mb-1">
                Tester l&apos;envoi d&apos;un SMS OTP via {selectedProvider}
              </label>
              <input
                type="text"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="+221771234567"
                className="w-full h-10 px-3 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
              />
            </div>

            <button
              type="button"
              disabled={testing}
              onClick={handleSendTestSms}
              className="sm:mt-5 h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Send className="w-3.5 h-3.5 text-amber-400" />
              <span>{testing ? 'Envoi en cours...' : 'Envoyer un SMS de test'}</span>
            </button>
          </div>

          {testResult && (
            <div
              role="alert"
              className={`p-3 rounded-2xl border font-bold flex items-center gap-2 ${
                testResult.success
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>
      </form>
    </div>
  );
};
