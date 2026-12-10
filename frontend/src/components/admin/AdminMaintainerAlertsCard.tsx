import React, { useState, useEffect, useCallback } from 'react';
import {
  BellRing,
  Mail,
  MessageSquare,
  Save,
  Send,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Activity,
  RefreshCw,
} from 'lucide-react';
import { MaintainerAlertConfig, MaintainerAlertEvent } from '../../types';
import { adminApi } from '../../services/adminService';

interface AdminMaintainerAlertsCardProps {
  onUpdated?: () => void;
}

export const AdminMaintainerAlertsCard: React.FC<AdminMaintainerAlertsCardProps> = ({
  onUpdated,
}) => {
  const [config, setConfig] = useState<MaintainerAlertConfig | null>(null);
  const [alerts, setAlerts] = useState<MaintainerAlertEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [probing, setProbing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [enabled, setEnabled] = useState(true);
  const [alertEmail, setAlertEmail] = useState('');
  const [alertPhone, setAlertPhone] = useState('');
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [smsEnabled, setSmsEnabled] = useState(true);
  const [emailWebhookUrl, setEmailWebhookUrl] = useState('');
  const [paymentFailureThreshold, setPaymentFailureThreshold] = useState(3);
  const [paymentFailureWindowMinutes, setPaymentFailureWindowMinutes] = useState(15);
  const [cooldownMinutes, setCooldownMinutes] = useState(10);
  const [testChannel, setTestChannel] = useState<'AUTO' | 'SMS' | 'EMAIL' | 'BOTH'>('AUTO');

  const loadAlertsData = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, listRes] = await Promise.all([
        adminApi.getMaintainerAlertConfig(),
        adminApi.getMaintainerAlerts(),
      ]);
      if (cfgRes.data?.data) {
        const c = cfgRes.data.data;
        setConfig(c);
        setEnabled(c.enabled);
        setAlertEmail(c.alertEmail || '');
        setAlertPhone(c.alertPhone || '');
        setEmailEnabled(c.emailEnabled);
        setSmsEnabled(c.smsEnabled);
        setPaymentFailureThreshold(c.paymentFailureThreshold);
        setPaymentFailureWindowMinutes(c.paymentFailureWindowMinutes);
        setCooldownMinutes(c.cooldownMinutes);
      }
      if (listRes.data?.data) {
        setAlerts(listRes.data.data);
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Impossible de charger la configuration des alertes.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlertsData();
  }, [loadAlertsData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await adminApi.updateMaintainerAlertConfig({
        enabled,
        alertEmail: alertEmail.trim() || undefined,
        alertPhone: alertPhone.trim() || undefined,
        emailEnabled,
        smsEnabled,
        emailWebhookUrl: emailWebhookUrl.trim() || undefined,
        paymentFailureThreshold,
        paymentFailureWindowMinutes,
        cooldownMinutes,
      });
      if (res.data?.data) {
        setConfig(res.data.data);
        setEmailWebhookUrl('');
      }
      setFeedback({
        type: 'success',
        message: res.data?.message || 'Configuration des alertes enregistrée.',
      });
      onUpdated?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Échec de l’enregistrement des alertes.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await adminApi.sendTestMaintainerAlert({ channel: testChannel });
      setFeedback({
        type: res.data?.data?.deliveryStatus === 'FAILED' ? 'error' : 'success',
        message: res.data?.message || 'Alerte de test exécutée.',
      });
      await loadAlertsData();
      onUpdated?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Échec de l’envoi de l’alerte de test.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleHealthProbe = async () => {
    setProbing(true);
    setFeedback(null);
    try {
      const res = await adminApi.runMaintainerHealthCheck();
      const dbOk = res.data?.data?.databaseOk;
      setFeedback({
        type: dbOk ? 'success' : 'error',
        message: dbOk
          ? 'Sonde santé OK : base de données accessible.'
          : 'Alerte : base de données inaccessible détectée !',
      });
      await loadAlertsData();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Erreur lors du test de santé.',
      });
    } finally {
      setProbing(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-black text-gray-900 flex items-center gap-2">
            <BellRing className="w-4 h-4 text-rose-600" />
            <span>Alertes automatiques Mainteneur (Email & SMS)</span>
          </h2>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Notification immédiate lorsqu&apos;un service tombe (DB / PayTech / réconciliation) ou que les paiements échouent de façon répétée.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={probing}
            onClick={handleHealthProbe}
            className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Activity className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
            <span>Sonde santé</span>
          </button>
          <button
            type="button"
            onClick={loadAlertsData}
            className="p-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
            title="Actualiser les alertes"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="p-6 space-y-5">
        {feedback && (
          <div
            className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="flex items-center gap-2.5 p-3 rounded-2xl border border-gray-200 bg-gray-50/70 cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="rounded text-purple-700 focus:ring-purple-500"
              />
              <div>
                <div className="text-xs font-black text-gray-900">Alertes activées</div>
                <div className="text-[11px] text-gray-500">Surveillance continue des pannes</div>
              </div>
            </label>

            <label className="flex items-center gap-2.5 p-3 rounded-2xl border border-gray-200 bg-gray-50/70 cursor-pointer">
              <input
                type="checkbox"
                checked={smsEnabled}
                onChange={(e) => setSmsEnabled(e.target.checked)}
                className="rounded text-purple-700 focus:ring-purple-500"
              />
              <div className="flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-purple-700" />
                <div>
                  <div className="text-xs font-black text-gray-900">Canal SMS</div>
                  <div className="text-[11px] text-gray-500">Via fournisseur OTP actif</div>
                </div>
              </div>
            </label>

            <label className="flex items-center gap-2.5 p-3 rounded-2xl border border-gray-200 bg-gray-50/70 cursor-pointer">
              <input
                type="checkbox"
                checked={emailEnabled}
                onChange={(e) => setEmailEnabled(e.target.checked)}
                className="rounded text-purple-700 focus:ring-purple-500"
              />
              <div className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-indigo-700" />
                <div>
                  <div className="text-xs font-black text-gray-900">Canal Email</div>
                  <div className="text-[11px] text-gray-500">
                    {config?.hasEmailWebhook ? `Webhook (${config.emailWebhookHost})` : 'Webhook HTTP optionnel'}
                  </div>
                </div>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">Téléphone Mainteneur (SMS)</label>
              <input
                type="text"
                value={alertPhone}
                onChange={(e) => setAlertPhone(e.target.value)}
                placeholder="+22177..."
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">Email Mainteneur</label>
              <input
                type="email"
                value={alertEmail}
                onChange={(e) => setAlertEmail(e.target.value)}
                placeholder="mainteneur@revibeflip.com"
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">
                Webhook relais Email {config?.hasEmailWebhook ? '(enregistré — laisser vide pour conserver)' : ''}
              </label>
              <input
                type="password"
                value={emailWebhookUrl}
                onChange={(e) => setEmailWebhookUrl(e.target.value)}
                placeholder={config?.hasEmailWebhook ? '••••••••••••' : 'https://...'}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">Seuil échecs paiement</label>
              <input
                type="number"
                min={1}
                max={50}
                value={paymentFailureThreshold}
                onChange={(e) => setPaymentFailureThreshold(Math.max(1, Number(e.target.value) || 3))}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">Fenêtre d&apos;observation (min)</label>
              <input
                type="number"
                min={1}
                max={120}
                value={paymentFailureWindowMinutes}
                onChange={(e) => setPaymentFailureWindowMinutes(Math.max(1, Number(e.target.value) || 15))}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">Délai anti-répétition (min)</label>
              <input
                type="number"
                min={0}
                max={120}
                value={cooldownMinutes}
                onChange={(e) => setCooldownMinutes(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <select
                value={testChannel}
                onChange={(e) => setTestChannel(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold bg-white outline-none"
              >
                <option value="AUTO">Canal auto (configuré)</option>
                <option value="SMS">SMS uniquement</option>
                <option value="EMAIL">Email uniquement</option>
                <option value="BOTH">SMS + Email</option>
              </select>
              <button
                type="button"
                disabled={testing}
                onClick={handleSendTest}
                className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{testing ? 'Envoi...' : "Tester l'alerte"}</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Enregistrement...' : 'Enregistrer les alertes'}</span>
            </button>
          </div>
        </form>

        {/* Historique des alertes envoyées */}
        <div className="border-t border-gray-100 pt-4">
          <h3 className="text-xs font-black text-gray-800 mb-2 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
            <span>Historique récent des alertes déclenchées ({alerts.length})</span>
          </h3>

          {alerts.length === 0 ? (
            <p className="text-xs text-gray-400 py-3">
              Aucune alerte critique déclenchée pour le moment.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-60 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Canal</th>
                    <th className="px-3 py-2">Statut</th>
                    <th className="px-3 py-2">Message</th>
                    <th className="px-3 py-2">Suivi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {alerts.map((a, idx) => (
                    <tr key={a.id || `${a.trackingId}-${idx}`} className="hover:bg-rose-50/20">
                      <td className="px-3 py-2 whitespace-nowrap text-gray-500">
                        {new Date(a.createdAt).toLocaleString('fr-FR')}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            a.severity === 'CRITICAL'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {a.alertType}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-semibold text-gray-700">
                        {a.channel} {a.recipient ? `(${a.recipient})` : ''}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            a.deliveryStatus === 'SENT'
                              ? 'bg-emerald-100 text-emerald-800'
                              : a.deliveryStatus === 'FAILED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {a.deliveryStatus}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-gray-800 max-w-md">{a.title} — {a.deliveryDetail || a.message}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-gray-500 whitespace-nowrap">
                        {a.trackingId || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
