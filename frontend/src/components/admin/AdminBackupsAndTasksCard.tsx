import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  HardDrive,
  Save,
  RotateCcw,
  CalendarClock,
  Play,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  ShieldAlert,
  X,
} from 'lucide-react';
import { MaintenanceBackup, ScheduledTaskStatus } from '../../types';
import { adminApi } from '../../services/adminService';
import { ConfirmModal } from '../common/ConfirmModal';

interface AdminBackupsAndTasksCardProps {
  tasksOpen: boolean;
  onToggleTasksOpen: () => void;
  onUpdated?: () => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 o';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export const AdminBackupsAndTasksCard: React.FC<AdminBackupsAndTasksCardProps> = ({
  tasksOpen,
  onToggleTasksOpen,
  onUpdated,
}) => {
  const [backups, setBackups] = useState<MaintenanceBackup[]>([]);
  const [tasks, setTasks] = useState<ScheduledTaskStatus[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(true);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [runningTaskKey, setRunningTaskKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Double confirmation restauration : Étape 1 -> Étape 2
  const [restoreStep1Target, setRestoreStep1Target] = useState<MaintenanceBackup | null>(null);
  const [restoreStep2Target, setRestoreStep2Target] = useState<MaintenanceBackup | null>(null);
  const [secondaryChecked, setSecondaryChecked] = useState(false);
  const [confirmationText, setConfirmationText] = useState('');
  const [restoring, setRestoring] = useState(false);

  const loadBackups = useCallback(async () => {
    setLoadingBackups(true);
    try {
      const res = await adminApi.getBackups();
      if (res.data?.data) {
        setBackups(res.data.data);
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Impossible de charger les sauvegardes.',
      });
    } finally {
      setLoadingBackups(false);
    }
  }, []);

  const loadTasks = useCallback(async () => {
    setLoadingTasks(true);
    try {
      const res = await adminApi.getScheduledTasks();
      if (res.data?.data) {
        setTasks(res.data.data);
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Impossible de charger les tâches planifiées.',
      });
    } finally {
      setLoadingTasks(false);
    }
  }, []);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  useEffect(() => {
    if (tasksOpen) {
      loadTasks();
    }
  }, [tasksOpen, loadTasks]);

  const handleBackupNow = async () => {
    setCreatingBackup(true);
    setFeedback(null);
    try {
      const res = await adminApi.createBackupNow();
      const created = res.data?.data;
      if (created) {
        setBackups((prev) => [created, ...prev]);
      } else {
        await loadBackups();
      }
      setFeedback({
        type: 'success',
        message: res.data?.message || 'Sauvegarde créée avec succès.',
      });
      onUpdated?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Échec lors de la création de la sauvegarde.',
      });
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleStartRestore = (backup: MaintenanceBackup) => {
    setFeedback(null);
    setRestoreStep1Target(backup);
  };

  const handleProceedToStep2 = () => {
    if (!restoreStep1Target) return;
    setRestoreStep2Target(restoreStep1Target);
    setRestoreStep1Target(null);
    setSecondaryChecked(false);
    setConfirmationText('');
  };

  const handleConfirmFinalRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreStep2Target) return;
    if (!secondaryChecked || confirmationText.trim().toUpperCase() !== 'RESTAURER') {
      setFeedback({
        type: 'error',
        message: 'Veuillez cocher la validation finale et saisir RESTAURER.',
      });
      return;
    }

    setRestoring(true);
    setFeedback(null);
    try {
      const res = await adminApi.restoreBackup(restoreStep2Target.id, {
        confirmPrimary: true,
        confirmSecondary: true,
        confirmationText: confirmationText.trim(),
      });
      setFeedback({
        type: 'success',
        message:
          res.data?.message ||
          `Sauvegarde ${restoreStep2Target.backupCode} restaurée avec succès.`,
      });
      setRestoreStep2Target(null);
      await loadBackups();
      onUpdated?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Échec de la restauration.',
      });
    } finally {
      setRestoring(false);
    }
  };

  const handleRunTaskNow = async (taskKey: string) => {
    setRunningTaskKey(taskKey);
    setFeedback(null);
    try {
      const res = await adminApi.runScheduledTaskNow(taskKey);
      const updated = res.data?.data;
      if (updated) {
        setTasks((prev) => prev.map((t) => (t.taskKey === updated.taskKey ? updated : t)));
      }
      if (taskKey === 'DAILY_AUTO_BACKUP') {
        await loadBackups();
      }
      setFeedback({
        type: updated?.lastStatus === 'FAILED' ? 'error' : 'success',
        message: res.data?.message || 'Tâche exécutée.',
      });
      onUpdated?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || "Erreur lors de l'exécution de la tâche.",
      });
    } finally {
      setRunningTaskKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="px-2 py-0.5 rounded hover:bg-black/5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* BLOC 1 : SAUVEGARDES & RESTAURATION */}
      <div
        id="maintenance-backups-section"
        className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-gray-900">
                Sauvegardes &amp; Restauration ({backups.length})
              </h2>
              <p className="text-[11px] text-gray-500">
                Protégez les configurations, catégories, pages légales, FAQ et modèles de textes. La restauration exige une double confirmation.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadBackups}
              disabled={loadingBackups}
              className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
              title="Actualiser la liste des sauvegardes"
            >
              <RefreshCw className={`w-4 h-4 ${loadingBackups ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleBackupNow}
              disabled={creatingBackup}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{creatingBackup ? 'Sauvegarde en cours...' : 'Sauvegarder maintenant'}</span>
            </button>
          </div>
        </div>

        {loadingBackups ? (
          <div className="p-8 text-center text-xs font-bold text-gray-500">
            Chargement des sauvegardes...
          </div>
        ) : backups.length === 0 ? (
          <div className="p-8 text-center text-xs text-gray-500 space-y-2">
            <p className="font-bold text-gray-700">Aucune sauvegarde enregistrée pour le moment.</p>
            <p>Cliquez sur « Sauvegarder maintenant » pour créer votre premier point de restauration.</p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Sauvegarde &amp; Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Contenu capturé</th>
                  <th className="px-4 py-3">Taille</th>
                  <th className="px-4 py-3">Dernière restauration</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {backups.map((b) => (
                  <tr key={b.id} className="hover:bg-emerald-50/20">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono font-black text-gray-900">{b.backupCode}</div>
                      <div className="text-[11px] text-gray-500 inline-flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(b.createdAt).toLocaleString('fr-FR')}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          b.triggerType === 'MANUAL'
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {b.triggerType === 'MANUAL' ? 'Manuelle' : 'Planifiée'}
                      </span>
                      <div className="text-[10px] text-gray-400 mt-0.5">{b.createdByName}</div>
                    </td>
                    <td className="px-4 py-3 text-gray-700 max-w-xs">
                      <div className="font-semibold">{b.recordSummary || '-'}</div>
                      {b.status !== 'COMPLETED' && b.errorMessage && (
                        <div className="text-[11px] text-rose-700 font-bold">{b.errorMessage}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-bold text-gray-800">
                      {formatBytes(b.sizeBytes)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[11px] text-gray-500">
                      {b.lastRestoredAt ? (
                        <div>
                          <div>{new Date(b.lastRestoredAt).toLocaleString('fr-FR')}</div>
                          {b.lastRestoredByName && (
                            <div className="text-[10px] text-gray-400">par {b.lastRestoredByName}</div>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400">Jamais restaurée</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={b.status !== 'COMPLETED'}
                        onClick={() => handleStartRestore(b)}
                        className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restaurer</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* BLOC 2 : TÂCHES PLANIFIÉES */}
      <div
        id="maintenance-tasks-section"
        className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-gray-900">
                Tâches planifiées &amp; Nettoyage automatique
              </h2>
              <p className="text-[11px] text-gray-500">
                Consultez le planning et le dernier résultat (suppression des OTP expirés, nettoyage des anciens brouillons, sauvegardes…).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleTasksOpen}
            className={`px-4 py-2 rounded-xl text-xs font-black inline-flex items-center gap-2 cursor-pointer shrink-0 transition-colors ${
              tasksOpen
                ? 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                : 'bg-sky-700 hover:bg-sky-800 text-white shadow-xs'
            }`}
          >
            <span>{tasksOpen ? 'Fermer les tâches planifiées' : 'Ouvrir les tâches planifiées'}</span>
            {tasksOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {tasksOpen && (
          <div className="p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-gray-500">
                {tasks.length} tâche(s) automatique(s) enregistrée(s)
              </span>
              <button
                type="button"
                onClick={loadTasks}
                disabled={loadingTasks}
                className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingTasks ? 'animate-spin' : ''}`} />
                <span>Actualiser</span>
              </button>
            </div>

            {loadingTasks && tasks.length === 0 ? (
              <div className="py-8 text-center font-bold text-gray-500">
                Chargement des tâches planifiées...
              </div>
            ) : (
              <div className="overflow-x-auto border border-gray-200/80 rounded-2xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Tâche automatique</th>
                      <th className="px-4 py-3">Planning</th>
                      <th className="px-4 py-3">Statut</th>
                      <th className="px-4 py-3">Dernier résultat</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {tasks.map((t) => {
                      const statusStyle =
                        t.lastStatus === 'SUCCESS'
                          ? 'bg-emerald-100 text-emerald-800'
                          : t.lastStatus === 'FAILED'
                          ? 'bg-rose-100 text-rose-800'
                          : t.lastStatus === 'SKIPPED'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-gray-100 text-gray-600';

                      const statusLabel =
                        t.lastStatus === 'SUCCESS'
                          ? 'Réussie'
                          : t.lastStatus === 'FAILED'
                          ? 'Échec'
                          : t.lastStatus === 'SKIPPED'
                          ? 'Ignorée'
                          : 'Jamais exécutée';

                      return (
                        <tr key={t.taskKey} className="hover:bg-sky-50/20">
                          <td className="px-4 py-3 max-w-xs">
                            <div className="font-black text-gray-900">{t.label}</div>
                            {t.description && (
                              <div className="text-[11px] text-gray-500 mt-0.5">
                                {t.description}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-bold text-gray-800">{t.scheduleLabel}</div>
                            <div className="text-[10px] font-mono text-gray-400">
                              {t.cronExpression}
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${statusStyle}`}
                            >
                              {statusLabel}
                            </span>
                            <div className="text-[10px] text-gray-400 mt-1">
                              {t.runCount} exécution(s)
                            </div>
                          </td>
                          <td className="px-4 py-3 max-w-sm">
                            <div className="text-gray-800 font-medium">
                              {t.lastResultMessage || 'En attente de la première exécution'}
                            </div>
                            {t.lastRunAt && (
                              <div className="text-[10px] text-gray-400 mt-0.5">
                                {new Date(t.lastRunAt).toLocaleString('fr-FR')}
                                {typeof t.lastDurationMs === 'number'
                                  ? ` • ${t.lastDurationMs} ms`
                                  : ''}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {t.canRunManually && (
                              <button
                                type="button"
                                disabled={runningTaskKey === t.taskKey}
                                onClick={() => handleRunTaskNow(t.taskKey)}
                                className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                <Play className="w-3.5 h-3.5" />
                                <span>
                                  {runningTaskKey === t.taskKey ? 'Exécution...' : 'Exécuter'}
                                </span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* CONFIRMATION 1 / 2 POUR RESTAURATION */}
      <ConfirmModal
        isOpen={!!restoreStep1Target}
        title={`Restaurer la sauvegarde ${restoreStep1Target?.backupCode || ''} ? (Étape 1 sur 2)`}
        message={
          restoreStep1Target
            ? `Vous êtes sur le point de restaurer la sauvegarde du ${new Date(
                restoreStep1Target.createdAt
              ).toLocaleString('fr-FR')} (${restoreStep1Target.recordSummary || ''}). Les paramètres, catégories, pages CMS, FAQ et modèles de textes actuels seront remplacés par ceux de cette sauvegarde. Souhaitez-vous passer à la confirmation finale ?`
            : ''
        }
        confirmLabel="Continuer (Étape 1/2)"
        variant="warning"
        onCancel={() => setRestoreStep1Target(null)}
        onConfirm={handleProceedToStep2}
      />

      {/* CONFIRMATION 2 / 2 (FINALE) POUR RESTAURATION */}
      {restoreStep2Target && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border-2 border-rose-300 overflow-hidden">
            <div className="px-6 py-4 bg-rose-50 border-b border-rose-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-900">
                <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
                <h3 className="text-sm font-black">
                  Confirmation finale requise (Étape 2 sur 2)
                </h3>
              </div>
              <button
                type="button"
                disabled={restoring}
                onClick={() => setRestoreStep2Target(null)}
                className="p-1 rounded-lg hover:bg-rose-100 text-rose-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmFinalRestore} className="p-6 space-y-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 space-y-1">
                <div className="font-black">Sauvegarde : {restoreStep2Target.backupCode}</div>
                <div className="text-[11px]">
                  Date : {new Date(restoreStep2Target.createdAt).toLocaleString('fr-FR')}
                </div>
                <div className="text-[11px]">{restoreStep2Target.recordSummary}</div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-gray-200 bg-gray-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={secondaryChecked}
                  onChange={(e) => setSecondaryChecked(e.target.checked)}
                  className="mt-0.5 rounded text-rose-600 focus:ring-rose-500"
                />
                <span className="font-bold text-gray-800 leading-snug">
                  Je confirme vouloir écraser la configuration, les pages CMS, la FAQ et les modèles actuels avec cette sauvegarde.
                </span>
              </label>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Saisissez <span className="font-mono text-rose-700">RESTAURER</span> pour confirmer :
                </label>
                <input
                  type="text"
                  value={confirmationText}
                  onChange={(e) => setConfirmationText(e.target.value)}
                  placeholder="RESTAURER"
                  autoFocus
                  className="w-full h-10 px-3 rounded-xl border border-gray-300 font-mono uppercase focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => setRestoreStep2Target(null)}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={
                    restoring ||
                    !secondaryChecked ||
                    confirmationText.trim().toUpperCase() !== 'RESTAURER'
                  }
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {restoring
                      ? 'Restauration en cours...'
                      : 'Confirmer définitivement la restauration'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
