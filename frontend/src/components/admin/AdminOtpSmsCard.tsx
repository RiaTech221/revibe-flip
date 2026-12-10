import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageSquareCode,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Send,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { OtpSmsConfig, SmsProviderType } from '../../types';
import { adminApi } from '../../services/adminService';

interface AdminOtpSmsCardProps {
  onConfigUpdated?: () => void;
}

export const AdminOtpSmsCard: React.FC<AdminOtpSmsCardProps> = ({ onConfigUpdated }) => {
  const [config, setConfig] = useState<OtpSmsConfig | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<SmsProviderType>('INTECH');

  // Champs INTECH (les secrets ne sont jamais pré-remplis en clair)
  const [intechApiUrl, setIntechApiUrl] = useState('https://gateway.intechsms.sn/api/send-sms');
  const [intechSenderId, setIntechSenderId] = useState('ReVibeFliP');
  const [intechApiKey, setIntechApiKey] = useState('');

  // Champs TWILIO (les secrets ne sont jamais pré-remplis en clair)
  const [twilioAccountSid, setTwilioAccountSid] = useState('');
  const [twilioAuthToken, setTwilioAuthToken] = useState('');
  const [twilioFromNumber, setTwilioFromNumber] = useState('');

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
      const res = await adminApi.getOtpSmsConfig();
      const data = res.data?.data;
      if (data) {
        setConfig(data);
        setSelectedProvider(data.activeProvider);
        setIntechApiUrl(data.intechApiUrl || 'https://gateway.intechsms.sn/api/send-sms');
        setIntechSenderId(data.intechSenderId || 'ReVibeFliP');
        setTwilioFromNumber(data.twilioFromNumber || '');
        // Ne jamais réafficher les clés secrètes en clair
        setIntechApiKey('');
        setTwilioAccountSid('');
        setTwilioAuthToken('');
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Impossible de charger la configuration OTP SMS.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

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
        intechApiUrl: intechApiUrl.trim() || undefined,
        intechSenderId: intechSenderId.trim() || undefined,
        intechApiKey: intechApiKey.trim() || undefined,
        twilioAccountSid: twilioAccountSid.trim() || undefined,
        twilioAuthToken: twilioAuthToken.trim() || undefined,
        twilioFromNumber: twilioFromNumber.trim() || undefined,
      });

      const updated = res.data?.data;
      if (updated) {
        setConfig(updated);
        setSelectedProvider(updated.activeProvider);
        setIntechApiUrl(updated.intechApiUrl || 'https://gateway.intechsms.sn/api/send-sms');
        setIntechSenderId(updated.intechSenderId || 'ReVibeFliP');
        setTwilioFromNumber(updated.twilioFromNumber || '');
      }
      // Toujours vider les champs secrets après enregistrement
      setIntechApiKey('');
      setTwilioAccountSid('');
      setTwilioAuthToken('');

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
          'Impossible de modifier le fournisseur OTP SMS. Vérifiez les identifiants.',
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
        intechApiUrl: intechApiUrl.trim() || undefined,
        intechSenderId: intechSenderId.trim() || undefined,
        intechApiKey: intechApiKey.trim() || undefined,
        twilioAccountSid: twilioAccountSid.trim() || undefined,
        twilioAuthToken: twilioAuthToken.trim() || undefined,
        twilioFromNumber: twilioFromNumber.trim() || undefined,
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
              Choisissez le fournisseur actif sans redéploiement. Les clés sont chiffrées et ne sont jamais réaffichées.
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
                {config?.intechConfigured ? 'Configuré' : 'Identifiants requis'}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">
              Passerelle locale Sénégal (app_key, sender, msisdn).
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
                {config?.twilioConfigured ? 'Configuré' : 'Identifiants requis'}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">
              API internationale Twilio (Account SID, Auth Token, Numéro From).
            </p>
          </button>
        </div>

        {/* 2. IDENTIFIANTS DU FOURNISSEUR SÉLECTIONNÉ */}
        {selectedProvider === 'INTECH' ? (
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-gray-900">Identifiants INTECH</h3>
              <span className="text-[11px] text-gray-500 inline-flex items-center gap-1">
                <Lock className="w-3 h-3" />
                Clé API chiffrée en base
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-gray-700 mb-1">URL API INTECH *</label>
                <input
                  type="url"
                  value={intechApiUrl}
                  onChange={(e) => setIntechApiUrl(e.target.value)}
                  placeholder="https://gateway.intechsms.sn/api/send-sms"
                  className="w-full h-10 px-3 rounded-xl bg-white border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Sender ID (max 11 car.)</label>
                <input
                  type="text"
                  maxLength={11}
                  value={intechSenderId}
                  onChange={(e) => setIntechSenderId(e.target.value)}
                  placeholder="ReVibeFliP"
                  className="w-full h-10 px-3 rounded-xl bg-white border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-gray-700">Clé API (app_key)</label>
                {config?.hasIntechApiKey && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    Enregistrée (masquée)
                  </span>
                )}
              </div>
              <input
                type="password"
                autoComplete="new-password"
                value={intechApiKey}
                onChange={(e) => setIntechApiKey(e.target.value)}
                placeholder={
                  config?.hasIntechApiKey
                    ? '•••••••• (laisser vide pour conserver la clé enregistrée)'
                    : 'Saisissez la clé app_key INTECH'
                }
                className="w-full h-10 px-3 rounded-xl bg-white border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-gray-900">Identifiants TWILIO</h3>
              <span className="text-[11px] text-gray-500 inline-flex items-center gap-1">
                <Lock className="w-3 h-3" />
                SID &amp; Token chiffrés en base
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-gray-700">Account SID</label>
                  {config?.hasTwilioAccountSid && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      Enregistré (masqué)
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={twilioAccountSid}
                  onChange={(e) => setTwilioAccountSid(e.target.value)}
                  placeholder={
                    config?.hasTwilioAccountSid
                      ? '•••••••• (laisser vide pour conserver)'
                      : 'ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-gray-700">Auth Token</label>
                  {config?.hasTwilioAuthToken && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      Enregistré (masqué)
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={twilioAuthToken}
                  onChange={(e) => setTwilioAuthToken(e.target.value)}
                  placeholder={
                    config?.hasTwilioAuthToken
                      ? '•••••••• (laisser vide pour conserver)'
                      : 'Saisissez le Auth Token Twilio'
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">
                Numéro d&apos;expédition (From) ou Messaging Service SID *
              </label>
              <input
                type="text"
                value={twilioFromNumber}
                onChange={(e) => setTwilioFromNumber(e.target.value)}
                placeholder="+15005550006 ou MGxxxxxxxxxxxxxxxx"
                className="w-full h-10 px-3 rounded-xl bg-white border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
            </div>
          </div>
        )}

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

        {/* 3. ENVOI D'UN SMS DE TEST */}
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
