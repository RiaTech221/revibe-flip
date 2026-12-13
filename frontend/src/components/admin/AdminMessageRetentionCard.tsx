import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Clock, ShieldAlert, Trash2 } from 'lucide-react';
import { adminApi } from '../../services/adminService';
import { useAuth } from '../../context/AuthContext';
import { usePlatformStatus } from '../../context/PlatformStatusContext';
import { Modal } from '../common/Modal';
import { needsRetentionConfirmation } from '../../utils/platformStatus';

interface RetentionConfig {
  enabled: boolean;
  retentionDays: number;
  minDays: number;
  maxDays: number;
  lastPurgeAt: string | null;
  lastPurgeDeletedCount: number | null;
}

interface RetentionPreview {
  retentionDays: number;
  eligibleMessageCount: number;
  protectedConversationCount: number;
}

export const AdminMessageRetentionCard: React.FC = () => {
  const { isAdmin } = useAuth();
  const { refreshStatus } = usePlatformStatus();

  const [config, setConfig] = useState<RetentionConfig | null>(null);
  const [draftEnabled, setDraftEnabled] = useState(false);
  const [draftDays, setDraftDays] = useState<number>(90);
  const [preview, setPreview] = useState<RetentionPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ enabled: boolean; days: number } | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    adminApi
      .getMessageRetention()
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data;
        if (data) {
          setConfig(data);
          setDraftEnabled(data.enabled);
          setDraftDays(data.retentionDays);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Impossible de charger les paramètres de suppression automatique des messages.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || !config) return;
    if (!Number.isFinite(draftDays) || draftDays < config.minDays || draftDays > config.maxDays) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setPreviewLoading(true);
    const timer = window.setTimeout(() => {
      adminApi
        .previewMessageRetention(draftDays)
        .then((res) => {
          if (!cancelled && res.data?.data) {
            setPreview(res.data.data);
          }
        })
        .catch(() => {
          if (!cancelled) setPreview(null);
        })
        .finally(() => {
          if (!cancelled) setPreviewLoading(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isAdmin, config, draftDays]);

  if (!isAdmin) return null;

  const commitUpdate = async (nextEnabled: boolean, nextDays: number) => {
    setError(null);
    setSavedFeedback(null);
    if (!config) return;
    if (!Number.isFinite(nextDays) || nextDays < config.minDays || nextDays > config.maxDays) {
      setError(`La durée doit être comprise entre ${config.minDays} et ${config.maxDays} jours.`);
      return;
    }
    setSaving(true);
    try {
      const res = await adminApi.updateMessageRetention({
        enabled: nextEnabled,
        retentionDays: nextDays,
      });
      const updated = res.data?.data;
      if (updated) {
        setConfig(updated);
        setDraftEnabled(updated.enabled);
        setDraftDays(updated.retentionDays);
      }
      await refreshStatus();
      setSavedFeedback(
        nextEnabled
          ? `Suppression automatique activée : les messages de plus de ${nextDays} jours seront purgés chaque jour.`
          : 'Suppression automatique des anciens messages désactivée.'
      );
      window.setTimeout(() => setSavedFeedback(null), 4000);
    } catch (err: any) {
      const msg = err?.response?.status === 400 ? err?.response?.data?.message : null;
      setError(msg || "Erreur lors de l'enregistrement des paramètres de messagerie.");
    } finally {
      setSaving(false);
    }
  };

  const requestUpdate = (nextEnabled: boolean, nextDays: number) => {
    if (!config || saving) return;
    if (!Number.isFinite(nextDays) || nextDays < config.minDays || nextDays > config.maxDays) {
      setError(`La durée doit être comprise entre ${config.minDays} et ${config.maxDays} jours.`);
      return;
    }
    if (needsRetentionConfirmation(config.enabled, config.retentionDays, nextEnabled, nextDays)) {
      setPendingAction({ enabled: nextEnabled, days: nextDays });
      setConfirmOpen(true);
      return;
    }
    commitUpdate(nextEnabled, nextDays);
  };

  const hasDurationChanged = config !== null && draftDays !== config.retentionDays;

  return (
    <div className="bg-white rounded-2xl p-4 border border-gray-150 shadow-sm space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-purple-50 border border-purple-200 text-purple-700 flex items-center justify-center shrink-0">
            <Trash2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-gray-900 leading-tight">
              Messagerie — Suppression automatique
            </h3>
            <p className="text-[11px] text-gray-500">
              Purge quotidienne (commandes en cours et signalements protégés).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {config && (
            <>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-bold text-gray-600 hidden sm:inline">
                  Durée (min {config.minDays} j) :
                </span>
                {[60, 90].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={saving}
                    onClick={() => setDraftDays(preset)}
                    className={`px-2.5 py-1 rounded-lg font-black text-xs border transition-colors cursor-pointer ${
                      draftDays === preset
                        ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-purple-50'
                    }`}
                  >
                    {preset} j
                  </button>
                ))}
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={config.minDays}
                    max={config.maxDays}
                    value={draftDays}
                    disabled={saving}
                    onChange={(e) => setDraftDays(parseInt(e.target.value, 10) || 0)}
                    aria-label="Nombre de jours personnalisé"
                    className="w-16 px-2 py-1 rounded-lg bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
                  />
                  <span className="text-gray-500 font-semibold">j</span>
                </div>
                {hasDurationChanged && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => requestUpdate(config.enabled, draftDays)}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                  >
                    {saving ? '...' : 'Appliquer'}
                  </button>
                )}
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={draftEnabled}
                disabled={saving}
                onClick={() => requestUpdate(!config.enabled, draftDays)}
                className={`px-3 py-1 rounded-full text-xs font-black transition-all cursor-pointer disabled:opacity-60 ${
                  config.enabled
                    ? 'bg-purple-700 hover:bg-purple-800 text-white shadow-xs'
                    : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200'
                }`}
              >
                {saving
                  ? 'Mise à jour...'
                  : config.enabled
                    ? `Activée (${config.retentionDays} j)`
                    : 'Désactivée'}
              </button>
            </>
          )}
        </div>
      </div>

      {savedFeedback && (
        <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>{savedFeedback}</span>
        </div>
      )}

      {error && (
        <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!config ? (
        <div className="h-10 rounded-xl bg-gray-100 animate-pulse" />
      ) : (
        <div className="px-3 py-1.5 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-950">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="font-semibold">
              {previewLoading
                ? 'Calcul...'
                : preview
                  ? `Aperçu (${preview.retentionDays} j) : ${preview.eligibleMessageCount} message(s) à supprimer • ${preview.protectedConversationCount} conversation(s) protégée(s)`
                  : `Minimum ${config.minDays} jours requis.`}
              </span>
            </div>
          {config.lastPurgeAt && (
            <span className="text-gray-600">
              Dernière purge : {new Date(config.lastPurgeAt).toLocaleDateString('fr-FR')} ({config.lastPurgeDeletedCount ?? 0})
            </span>
          )}
        </div>
      )}

      <Modal
        isOpen={confirmOpen}
        onClose={() => {
          setConfirmOpen(false);
          setPendingAction(null);
        }}
        title="Confirmer la suppression automatique définitive ?"
        subtitle="Les messages supprimés ne pourront pas être restaurés."
        icon={<ShieldAlert className="w-5 h-5 text-rose-600" />}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirmOpen(false);
                setPendingAction(null);
              }}
              className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={() => {
                if (pendingAction) {
                  const action = pendingAction;
                  setConfirmOpen(false);
                  setPendingAction(null);
                  commitUpdate(action.enabled, action.days);
                }
              }}
              className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
            >
              Confirmer la suppression définitive
            </button>
          </div>
        }
      >
        <div className="space-y-2 text-xs text-gray-600 leading-relaxed">
          <p>
            Les messages de plus de <strong>{pendingAction?.days ?? draftDays} jours</strong> seront
            supprimés <strong>définitivement</strong> lors de la tâche quotidienne.
          </p>
          {preview && (
            <p className="font-bold text-rose-700">
              Estimation actuelle : {preview.eligibleMessageCount} message(s) concerné(s).
            </p>
          )}
          <p className="text-[11px] text-gray-500">
            Les conversations liées à une commande en cours ou à un signalement non traité restent protégées.
          </p>
        </div>
      </Modal>
    </div>
  );
};
