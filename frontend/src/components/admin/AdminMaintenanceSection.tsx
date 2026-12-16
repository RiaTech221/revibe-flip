import React, { useState, useEffect, useCallback } from 'react';
import {
  Wrench,
  RefreshCw,
  ShieldAlert,
  RotateCcw,
  Unlock,
  LogOut,
  AlertTriangle,
  CheckCircle2,
  Database,
  Activity,
  Search,
  Trash2,
  Clock,
  ShieldCheck,
  Filter,
  FileEdit,
  CalendarClock,
} from 'lucide-react';
import {
  MaintenanceOverview,
  BlockedPayoutItem,
  MaintenanceUserItem,
  RateLimitEntryItem,
  SystemErrorItem,
  User,
} from '../../types';
import { adminApi } from '../../services/adminService';
import { ConfirmModal } from '../common/ConfirmModal';
import { AdminOtpSmsCard } from './AdminOtpSmsCard';
import { AdminMaintainerAlertsCard } from './AdminMaintainerAlertsCard';
import { AdminTextTemplatesCard } from './AdminTextTemplatesCard';
import { AdminBackupsAndTasksCard } from './AdminBackupsAndTasksCard';
import { AdminPlatformHealthCard } from './AdminPlatformHealthCard';
import { AdminContactBotCard } from './AdminContactBotCard';

interface AdminMaintenanceSectionProps {
  currentUser: User | null;
  formatPrice: (price?: number | null) => string;
  formatDate: (dateStr?: string) => string;
  onActionCompleted?: () => void;
  onOpenSettings?: () => void;
}

export const AdminMaintenanceSection: React.FC<AdminMaintenanceSectionProps> = ({
  currentUser,
  formatPrice,
  formatDate,
  onActionCompleted,
  onOpenSettings,
}) => {
  const [overview, setOverview] = useState<MaintenanceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [userQuery, setUserQuery] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Filtres des journaux d'erreurs récents
  const [filteredErrors, setFilteredErrors] = useState<SystemErrorItem[] | null>(null);
  const [logLevelFilter, setLogLevelFilter] = useState<'ALL' | 'CRITICAL' | 'ERROR' | 'WARN'>('ALL');
  const [logCategoryFilter, setLogCategoryFilter] = useState('ALL');
  const [logQuery, setLogQuery] = useState('');
  const [logFromDate, setLogFromDate] = useState('');
  const [logToDate, setLogToDate] = useState('');
  const [logsLoading, setLogsLoading] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    variant: 'danger' | 'warning' | 'primary';
    onConfirm: () => Promise<void>;
  } | null>(null);

  const fetchOverview = useCallback(async (search = userQuery) => {
    setLoading(true);
    try {
      const res = await adminApi.getMaintenanceOverview(search.trim() || undefined);
      if (res.data?.data) {
        setOverview(res.data.data);
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Impossible de charger les données de maintenance.',
      });
    } finally {
      setLoading(false);
    }
  }, [userQuery]);

  const fetchFilteredLogs = useCallback(async (
    level = logLevelFilter,
    category = logCategoryFilter,
    query = logQuery,
    from = logFromDate,
    to = logToDate
  ) => {
    setLogsLoading(true);
    try {
      const res = await adminApi.getErrorLogs({
        level: level !== 'ALL' ? level : undefined,
        category: category !== 'ALL' ? category : undefined,
        query: query.trim() || undefined,
        from: from || undefined,
        to: to || undefined,
      });
      if (res.data?.data) {
        setFilteredErrors(res.data.data);
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Impossible de filtrer les journaux d’erreurs.',
      });
    } finally {
      setLogsLoading(false);
    }
  }, [logLevelFilter, logCategoryFilter, logQuery, logFromDate, logToDate]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const runConfirmedAction = async (fn: () => Promise<string>) => {
    setActionBusy(true);
    setFeedback(null);
    try {
      const msg = await fn();
      setFeedback({ type: 'success', message: msg });
      await fetchOverview();
      onActionCompleted?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Erreur lors de l’opération de maintenance.',
      });
    } finally {
      setActionBusy(false);
      setConfirmState(null);
    }
  };

  const askRetryPayout = (item: BlockedPayoutItem) => {
    setConfirmState({
      title: `Relancer la libération de fonds (${item.orderNumber}) ?`,
      message: `Cette action va relancer une seule fois le versement de ${formatPrice(
        item.sellerPayout
      )} vers ${item.sellerName} (${item.sellerPhone || 'téléphone manquant'}). L'opération est verrouillée contre tout doublon et journalisée.`,
      confirmLabel: 'Relancer le virement',
      variant: 'warning',
      onConfirm: () =>
        runConfirmedAction(async () => {
          const res = await adminApi.retryBlockedPayout(item.orderId);
          return res.data?.data?.message || 'Relance exécutée.';
        }),
    });
  };

  const askUnblockUser = (u: MaintenanceUserItem) => {
    setConfirmState({
      title: `Débloquer ${u.fullName} ?`,
      message: `Les compteurs OTP, le verrouillage de connexion et les limites de débit associés à ${u.phone} seront réinitialisés immédiatement et journalisés.`,
      confirmLabel: 'Débloquer le compte',
      variant: 'primary',
      onConfirm: () =>
        runConfirmedAction(async () => {
          const res = await adminApi.unblockUserOtpAndRateLimit(u.id);
          return res.data?.message || `${u.fullName} débloqué avec succès.`;
        }),
    });
  };

  const askForceLogout = (u: MaintenanceUserItem) => {
    setConfirmState({
      title: `Forcer la déconnexion de ${u.fullName} ?`,
      message: `Toutes les sessions actives (${u.activeSessionCount} jeton(s) refresh et tous les jetons d'accès JWT en cours) de ${u.phone} seront immédiatement révoquées. Cette action est journalisée.`,
      confirmLabel: 'Révoquer toutes les sessions',
      variant: 'danger',
      onConfirm: () =>
        runConfirmedAction(async () => {
          const res = await adminApi.forceLogoutUser(u.id);
          return res.data?.data?.message || 'Toutes les sessions ont été révoquées.';
        }),
    });
  };

  const askUnblockRateLimit = (entry: RateLimitEntryItem) => {
    setConfirmState({
      title: 'Lever cette limitation de débit ?',
      message: `La clé « ${entry.bucketKey} » sera supprimée de la table de limitation et journalisée.`,
      confirmLabel: 'Lever la limite',
      variant: 'warning',
      onConfirm: () =>
        runConfirmedAction(async () => {
          await adminApi.unblockRateLimitEntry(entry.id);
          return `Limitation levée pour ${entry.bucketKey}.`;
        }),
    });
  };

  const askReconcilePayments = () => {
    setConfirmState({
      title: 'Vérifier les paiements en attente ?',
      message: 'Le backend va interroger PayTech pour les paiements bloqués en statut INITIATED depuis plus de 5 minutes.',
      confirmLabel: 'Lancer la vérification',
      variant: 'primary',
      onConfirm: () =>
        runConfirmedAction(async () => {
          await adminApi.reconcilePendingPayments();
          return 'Vérification des paiements en attente exécutée.';
        }),
    });
  };

  const askClearErrors = () => {
    setConfirmState({
      title: 'Effacer le journal des erreurs capturées ?',
      message: 'Les erreurs système affichées dans cette interface seront vidées (l’action reste enregistrée dans le journal d’audit).',
      confirmLabel: 'Effacer les erreurs',
      variant: 'warning',
      onConfirm: () =>
        runConfirmedAction(async () => {
          await adminApi.clearMaintenanceErrors();
          return 'Journal des erreurs système vidé.';
        }),
    });
  };

  const health = overview?.health;
  const blockedPayouts = overview?.blockedPayouts || [];
  const blockedUsers = overview?.blockedUsers || [];
  const users = overview?.users || [];
  const rateLimits = overview?.rateLimitEntries || [];
  const recentErrors = filteredErrors !== null ? filteredErrors : overview?.recentErrors || [];
  const availableCategories = Array.from(
    new Set((overview?.recentErrors || []).map((e) => e.category).filter(Boolean))
  );

  return (
    <div className="space-y-3.5 animate-fadeIn">
      {/* 1. EN-TÊTE & SANTÉ SYSTÈME */}
      <div className="bg-white rounded-2xl p-4 border border-gray-200/80 shadow-xs space-y-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" />
              </div>
              <h1 className="text-lg font-black text-gray-900 truncate">Maintenance &amp; Incidents</h1>
            </div>

            <button
              type="button"
              onClick={() => fetchOverview()}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTemplatesOpen(true);
                requestAnimationFrame(() => {
                  document
                    .getElementById('maintenance-templates-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                });
              }}
              className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileEdit className="w-3.5 h-3.5" />
              <span>Modèles de textes</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTasksOpen(true);
                requestAnimationFrame(() => {
                  document
                    .getElementById('maintenance-tasks-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                });
              }}
              className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Tâches planifiées</span>
            </button>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold cursor-pointer"
              >
                Interrupteurs &amp; Paramètres
              </button>
            )}
            <button
              type="button"
              onClick={askReconcilePayments}
              className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Paiements PayTech</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span>{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="px-2 py-0.5 rounded hover:bg-black/5 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Cartes Santé compactes */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
          <div className="px-3 py-2 rounded-xl bg-gray-50 border border-gray-200/70">
            <div className="flex items-center gap-1 text-[11px] text-gray-500 font-bold">
              <Database className="w-3 h-3" />
              <span>Base de données</span>
            </div>
            <div className={`text-xs sm:text-sm font-black mt-0.5 ${health?.databaseOk ? 'text-emerald-700' : 'text-rose-700'}`}>
              {health ? (health.databaseOk ? 'Opérationnelle' : 'Erreur') : '...'}
            </div>
          </div>

          <div className="px-3 py-2 rounded-xl bg-gray-50 border border-gray-200/70">
            <div className="flex items-center gap-1 text-[11px] text-gray-500 font-bold">
              <ShieldAlert className="w-3 h-3" />
              <span>Mode Maintenance</span>
            </div>
            <div className={`text-xs sm:text-sm font-black mt-0.5 ${health?.maintenanceMode ? 'text-amber-700' : 'text-gray-900'}`}>
              {health ? (health.maintenanceMode ? 'Activé' : 'Désactivé') : '...'}
            </div>
          </div>

          <div className="px-3 py-2 rounded-xl bg-gray-50 border border-gray-200/70">
            <div className="text-[11px] text-gray-500 font-bold">Fonds bloqués</div>
            <div className={`text-base font-black leading-tight mt-0.5 ${(health?.blockedPayoutCount || 0) > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
              {health?.blockedPayoutCount ?? 0}
            </div>
          </div>

          <div className="px-3 py-2 rounded-xl bg-gray-50 border border-gray-200/70">
            <div className="text-[11px] text-gray-500 font-bold">Comptes bloqués</div>
            <div className={`text-base font-black leading-tight mt-0.5 ${(health?.blockedUsersCount || 0) > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
              {health?.blockedUsersCount ?? 0}
            </div>
          </div>

          <div className="px-3 py-2 rounded-xl bg-gray-50 border border-gray-200/70">
            <div className="flex items-center gap-1 text-[11px] text-gray-500 font-bold">
              <Activity className="w-3 h-3" />
              <span>Sessions actives</span>
            </div>
            <div className="text-base font-black leading-tight text-purple-700 mt-0.5">
              {health?.activeSessionsTotal ?? 0}
            </div>
          </div>

          <div className="px-3 py-2 rounded-xl bg-gray-50 border border-gray-200/70">
            <div className="text-[11px] text-gray-500 font-bold">Erreurs capturées</div>
            <div className={`text-base font-black leading-tight mt-0.5 ${(health?.recentErrorsCount || 0) > 0 ? 'text-rose-600' : 'text-gray-900'}`}>
              {health?.recentErrorsCount ?? 0}
            </div>
          </div>
        </div>
      </div>

      {/* 1B. TABLEAU DE BORD DE SANTÉ DE LA PLATEFORME (US-45) */}
      <AdminPlatformHealthCard
        formatDate={formatDate}
        onTested={onActionCompleted}
      />

      {/* 2. CONFIGURATION FOURNISSEUR OTP SMS (INTECH / TWILIO) */}
      <AdminOtpSmsCard onConfigUpdated={onActionCompleted} />

      {/* 2B. ALERTES AUTOMATIQUES MAINTENEUR (EMAIL / SMS) */}
      <AdminMaintainerAlertsCard onUpdated={onActionCompleted} />

      {/* 2B-BIS. BOT DE DÉTECTION ET MASQUAGE DES COORDONNÉES EN MESSAGERIE */}
      <AdminContactBotCard formatDate={formatDate} onUpdated={onActionCompleted} />

      {/* 2C. MODÈLES DE TEXTES & MESSAGES (OTP SMS, NOTIFICATIONS, PAGES D'AIDE) */}
      <AdminTextTemplatesCard
        isOpen={templatesOpen}
        onToggleOpen={() => setTemplatesOpen((prev) => !prev)}
        onUpdated={onActionCompleted}
      />

      {/* 2D. SAUVEGARDES, RESTAURATION & TÂCHES PLANIFIÉES */}
      <AdminBackupsAndTasksCard
        tasksOpen={tasksOpen}
        onToggleTasksOpen={() => setTasksOpen((prev) => !prev)}
        onUpdated={onActionCompleted}
      />

      {/* 3. LIBÉRATIONS DE FONDS BLOQUÉES */}
      <div className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-black text-gray-900">
              Libérations de fonds bloquées ({blockedPayouts.length})
            </h2>
            <p className="text-[11px] text-gray-500">
              Virements vendeurs en échec ou en attente d&apos;intervention manuelle (verrouillés anti-doublon).
            </p>
          </div>
        </div>

        {blockedPayouts.length === 0 ? (
          <div className="p-8 text-center text-xs text-emerald-700 font-bold flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Aucune libération de fonds bloquée actuellement.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Commande</th>
                  <th className="px-4 py-3">Vendeur</th>
                  <th className="px-4 py-3">Net vendeur</th>
                  <th className="px-4 py-3">Statut virement</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {blockedPayouts.map((bp) => (
                  <tr key={bp.paymentId} className="hover:bg-purple-50/30">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-black text-gray-900">{bp.orderNumber}</div>
                      <div className="text-[11px] text-gray-400">
                        {bp.paymentMethod} &bull; {formatDate(bp.createdAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-bold text-gray-800">{bp.sellerName}</div>
                      <div className="text-[11px] text-gray-500">{bp.sellerPhone || 'Téléphone manquant'}</div>
                    </td>
                    <td className="px-4 py-3 font-black text-purple-700 whitespace-nowrap">
                      {formatPrice(bp.sellerPayout)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          bp.payoutStatus === 'PROCESSING'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {bp.payoutStatus}
                      </span>
                      {bp.payoutReference && bp.payoutReference !== 'N/A' && (
                        <span className="ml-2 text-[10px] font-mono text-gray-400">{bp.payoutReference}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={!bp.retryable || actionBusy}
                        onClick={() => askRetryPayout(bp)}
                        className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:bg-gray-200 disabled:text-gray-400 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{bp.retryable ? 'Relancer le virement' : 'En cours (PROCESSING)'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. DÉBLOCAGE UTILISATEURS (OTP / RATE-LIMIT) & DÉCONNEXION FORCÉE */}
      <div className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-black text-gray-900">
              Utilisateurs, Blocages OTP / Débit &amp; Sessions actives
            </h2>
            <p className="text-[11px] text-gray-500">
              Débloquez un compte bloqué par OTP/limite de débit ou révoquez toutes les sessions d&apos;un utilisateur.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Rechercher nom, téléphone, email..."
              className="w-full h-9 pl-9 pr-3 rounded-xl bg-gray-50 border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-purple-600"
            />
          </div>
        </div>

        {blockedUsers.length > 0 && (
          <div className="px-6 py-3 bg-amber-50/70 border-b border-amber-200/70 flex flex-wrap items-center gap-2 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="font-bold text-amber-900">
              {blockedUsers.length} utilisateur(s) actuellement bloqué(s) :
            </span>
            {blockedUsers.map((bu) => (
              <button
                key={bu.id}
                type="button"
                onClick={() => askUnblockUser(bu)}
                className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold hover:bg-amber-100 cursor-pointer"
              >
                Débloquer {bu.fullName} ({bu.phone})
              </button>
            ))}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Utilisateur</th>
                <th className="px-4 py-3">État OTP / Connexion / Débit</th>
                <th className="px-4 py-3">Sessions actives</th>
                <th className="px-4 py-3 text-right">Actions Mainteneur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {users.map((u) => {
                const isBlocked = u.otpBlocked || u.loginLocked || u.rateLimited;
                const isMe = currentUser?.id === u.id;

                return (
                  <tr key={u.id} className="hover:bg-purple-50/30">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-bold text-gray-900">
                        {u.fullName}
                        {isMe && (
                          <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            Vous
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-gray-500">
                        {u.phone} {u.email ? `• ${u.email}` : ''}
                      </div>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {u.otpBlocked && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                            OTP bloqué ({Math.max(u.otpAttempts, u.resetOtpAttempts)}/3)
                          </span>
                        )}
                        {u.loginLocked && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                            Connexion verrouillée
                          </span>
                        )}
                        {u.rateLimited && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Limite de débit
                          </span>
                        )}
                        {!isBlocked && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            Normal (OTP: {u.otpAttempts}, Échecs: {u.failedLoginAttempts})
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-bold text-gray-900">{u.activeSessionCount}</span>{' '}
                      <span className="text-gray-400">refresh</span>
                      <span className="ml-2 text-[10px] text-gray-400 font-mono">
                        v{u.tokenVersion}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => askUnblockUser(u)}
                          className={`px-2.5 py-1.5 rounded-xl font-bold inline-flex items-center gap-1 cursor-pointer ${
                            isBlocked
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-emerald-700'
                          }`}
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Débloquer</span>
                        </button>

                        {!isMe && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => askForceLogout(u)}
                            className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Forcer déconnexion</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. LIMITATIONS DE DÉBIT PERSISTANTES (IP & CLÉS) */}
      {rateLimits.length > 0 && (
        <div className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="text-sm sm:text-base font-black text-gray-900">
              Compteurs de limite de débit ({rateLimits.length})
            </h2>
          </div>
          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-2.5">Clé (Téléphone / IP / Route)</th>
                  <th className="px-4 py-2.5">Requêtes</th>
                  <th className="px-4 py-2.5">État</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rateLimits.map((rl) => (
                  <tr key={rl.id} className="hover:bg-gray-50">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-gray-800">{rl.bucketKey}</td>
                    <td className="px-4 py-2.5 font-bold text-gray-900">{rl.requestCount}</td>
                    <td className="px-4 py-2.5">
                      {rl.currentlyBlocked ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                          Bloqué jusqu&apos;à {formatDate(rl.blockedUntil)}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-bold">
                          Actif
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => askUnblockRateLimit(rl)}
                        className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold cursor-pointer"
                      >
                        Lever
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. JOURNAUX D'ERREURS RÉCENTES AVEC NIVEAU, DATE, TRACKING ID ET FILTRES */}
      <div className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-black text-gray-900">
              Journaux d&apos;erreurs récentes ({recentErrors.length})
            </h2>
            <p className="text-[11px] text-gray-500">
              Incidents techniques, pannes de services et refus de paiement avec date, niveau et identifiant de suivi.
            </p>
          </div>
          {recentErrors.length > 0 && (
            <button
              type="button"
              onClick={askClearErrors}
              className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-rose-50 text-gray-700 hover:text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Vider</span>
            </button>
          )}
        </div>

        {/* Barre de filtrage des journaux */}
        <div className="px-6 py-3 bg-gray-50/70 border-b border-gray-100 flex flex-wrap items-center gap-2 text-xs">
          <Filter className="w-3.5 h-3.5 text-gray-400 shrink-0" />
          <select
            aria-label="Filtrer par niveau"
            value={logLevelFilter}
            onChange={(e) => {
              const val = e.target.value as 'ALL' | 'CRITICAL' | 'ERROR' | 'WARN';
              setLogLevelFilter(val);
              fetchFilteredLogs(val, logCategoryFilter, logQuery, logFromDate, logToDate);
            }}
            className="px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white font-bold text-gray-700 outline-none"
          >
            <option value="ALL">Tous niveaux</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="ERROR">ERROR</option>
            <option value="WARN">WARN</option>
          </select>

          <select
            aria-label="Filtrer par catégorie"
            value={logCategoryFilter}
            onChange={(e) => {
              const val = e.target.value;
              setLogCategoryFilter(val);
              fetchFilteredLogs(logLevelFilter, val, logQuery, logFromDate, logToDate);
            }}
            className="px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white font-semibold text-gray-700 outline-none"
          >
            <option value="ALL">Toutes catégories</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Date de début"
            value={logFromDate}
            onChange={(e) => {
              const val = e.target.value;
              setLogFromDate(val);
              fetchFilteredLogs(logLevelFilter, logCategoryFilter, logQuery, val, logToDate);
            }}
            className="px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-gray-700 outline-none"
          />

          <input
            type="date"
            aria-label="Date de fin"
            value={logToDate}
            onChange={(e) => {
              const val = e.target.value;
              setLogToDate(val);
              fetchFilteredLogs(logLevelFilter, logCategoryFilter, logQuery, logFromDate, val);
            }}
            className="px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-gray-700 outline-none"
          />

          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={logQuery}
              onChange={(e) => setLogQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  fetchFilteredLogs();
                }
              }}
              placeholder="Identifiant de suivi, source, message..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-gray-200 bg-white text-gray-800 outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <button
            type="button"
            disabled={logsLoading}
            onClick={() => fetchFilteredLogs()}
            className="px-3 py-1.5 rounded-xl bg-gray-900 hover:bg-black text-white font-bold cursor-pointer"
          >
            Filtrer
          </button>

          {filteredErrors !== null && (
            <button
              type="button"
              onClick={() => {
                setLogLevelFilter('ALL');
                setLogCategoryFilter('ALL');
                setLogQuery('');
                setLogFromDate('');
                setLogToDate('');
                setFilteredErrors(null);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 text-gray-600 hover:text-gray-900 font-semibold cursor-pointer"
            >
              Réinitialiser
            </button>
          )}
        </div>

        {recentErrors.length === 0 ? (
          <div className="p-8 text-center text-xs text-emerald-700 font-bold flex items-center justify-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            <span>
              {filteredErrors !== null
                ? 'Aucune erreur ne correspond aux filtres sélectionnés.'
                : 'Aucune erreur système enregistrée sur la session serveur actuelle.'}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Niveau</th>
                  <th className="px-4 py-2.5">Catégorie</th>
                  <th className="px-4 py-2.5">Source</th>
                  <th className="px-4 py-2.5">Message</th>
                  <th className="px-4 py-2.5">Identifiant de suivi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {recentErrors.map((err) => {
                  const lvl = (err.level || 'ERROR').toUpperCase();
                  const lvlClass =
                    lvl === 'CRITICAL'
                      ? 'bg-red-100 text-red-800 border-red-200'
                      : lvl === 'WARN'
                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : 'bg-rose-100 text-rose-800 border-rose-200';

                  return (
                    <tr key={err.id} className="hover:bg-rose-50/30">
                      <td className="px-4 py-2.5 whitespace-nowrap text-gray-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(err.occurredAt).toLocaleString('fr-FR')}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-black ${lvlClass}`}>
                          {lvl}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-800 text-[10px] font-bold">
                          {err.category}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-gray-700 whitespace-nowrap">
                        {err.source}
                      </td>
                      <td className="px-4 py-2.5 text-gray-800 max-w-md">{err.message}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-purple-700 font-bold whitespace-nowrap">
                        {err.trackingId || '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODALE DE CONFIRMATION OBLIGATOIRE POUR CHAQUE ACTION */}
      <ConfirmModal
        isOpen={!!confirmState}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant}
        loading={actionBusy}
        onCancel={() => {
          if (!actionBusy) setConfirmState(null);
        }}
        onConfirm={async () => {
          if (confirmState) {
            await confirmState.onConfirm();
          }
        }}
      />
    </div>
  );
};
