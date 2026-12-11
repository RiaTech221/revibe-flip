import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  Server,
  Database,
  MessageSquare,
  CreditCard,
  Cloud,
  Wifi,
  RefreshCw,
  Play,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  GitBranch,
  Clock,
  Tag,
} from 'lucide-react';
import {
  PlatformHealthDashboard,
  PlatformServiceKey,
  ServiceHealthItem,
  ServiceHealthStatus,
} from '../../types';
import { adminApi } from '../../services/adminService';

interface AdminPlatformHealthCardProps {
  formatDate: (dateStr?: string) => string;
  onTested?: () => void;
}

const SERVICE_ICONS: Record<PlatformServiceKey, React.FC<{ className?: string }>> = {
  API: Server,
  DATABASE: Database,
  SMS: MessageSquare,
  PAYTECH: CreditCard,
  CLOUDINARY: Cloud,
  WEBSOCKET: Wifi,
};

const STATUS_STYLES: Record<
  ServiceHealthStatus,
  {
    cardBorder: string;
    badge: string;
    dot: string;
    iconBox: string;
    label: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  GREEN: {
    cardBorder: 'border-emerald-200/90 bg-emerald-50/25',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
    iconBox: 'bg-emerald-100 text-emerald-700',
    label: 'Opérationnel',
    Icon: CheckCircle2,
  },
  ORANGE: {
    cardBorder: 'border-amber-200/90 bg-amber-50/30',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    iconBox: 'bg-amber-100 text-amber-700',
    label: 'Dégradé',
    Icon: AlertTriangle,
  },
  RED: {
    cardBorder: 'border-rose-200/90 bg-rose-50/35',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    dot: 'bg-rose-500',
    iconBox: 'bg-rose-100 text-rose-700',
    label: 'En panne',
    Icon: XCircle,
  },
};

function formatUptime(uptimeSeconds?: number): string {
  if (uptimeSeconds === undefined || uptimeSeconds === null) return '—';
  const days = Math.floor(uptimeSeconds / 86400);
  const hours = Math.floor((uptimeSeconds % 86400) / 3600);
  const mins = Math.floor((uptimeSeconds % 3600) / 60);
  if (days > 0) return `${days}j ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${uptimeSeconds % 60}s`;
  return `${uptimeSeconds}s`;
}

function computeWorstStatus(services: ServiceHealthItem[]): ServiceHealthStatus {
  if (services.some((s) => s.status === 'RED')) return 'RED';
  if (services.some((s) => s.status === 'ORANGE')) return 'ORANGE';
  return 'GREEN';
}

export const AdminPlatformHealthCard: React.FC<AdminPlatformHealthCardProps> = ({
  formatDate,
  onTested,
}) => {
  const [dashboard, setDashboard] = useState<PlatformHealthDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [testingKey, setTestingKey] = useState<PlatformServiceKey | 'ALL' | null>(null);
  const [lastTestBanner, setLastTestBanner] = useState<{
    serviceKey: string;
    status: ServiceHealthStatus;
    message: string;
  } | null>(null);
  const [serviceTestFeedback, setServiceTestFeedback] = useState<
    Partial<Record<PlatformServiceKey, { status: ServiceHealthStatus; message: string }>>
  >({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await adminApi.getPlatformHealthDashboard();
      if (res.data?.data) {
        setDashboard(res.data.data);
      }
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          'Impossible de récupérer le tableau de santé de la plateforme.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const handleTestService = async (serviceKey: PlatformServiceKey) => {
    setTestingKey(serviceKey);
    setErrorMsg(null);
    try {
      const res = await adminApi.testServiceHealth(serviceKey);
      const updated = res.data?.data;
      if (updated) {
        setDashboard((prev) => {
          if (!prev) return prev;
          const nextServices = prev.services.map((s) =>
            s.serviceKey === serviceKey ? updated : s
          );
          const nextOverall = computeWorstStatus(nextServices);
          return {
            ...prev,
            overallStatus: nextOverall,
            overallLabel: STATUS_STYLES[nextOverall].label,
            services: nextServices,
          };
        });
        const resultMsg = `${updated.summary}${
          updated.latencyMs !== null && updated.latencyMs !== undefined
            ? ` (${updated.latencyMs} ms)`
            : ''
        }`;
        setServiceTestFeedback((prev) => ({
          ...prev,
          [serviceKey]: {
            status: updated.status,
            message: resultMsg,
          },
        }));
        setLastTestBanner({
          serviceKey: updated.label,
          status: updated.status,
          message: res.data?.message || resultMsg,
        });
      }
      onTested?.();
    } catch (err: any) {
      const msg =
        err?.response?.data?.message || `Échec du test pour le service ${serviceKey}.`;
      setServiceTestFeedback((prev) => ({
        ...prev,
        [serviceKey]: { status: 'RED', message: msg },
      }));
      setErrorMsg(msg);
    } finally {
      setTestingKey(null);
    }
  };

  const handleTestAll = async () => {
    setTestingKey('ALL');
    setErrorMsg(null);
    try {
      const res = await adminApi.testAllServicesHealth();
      if (res.data?.data) {
        const next = res.data.data;
        setDashboard(next);
        const perService: Partial<
          Record<PlatformServiceKey, { status: ServiceHealthStatus; message: string }>
        > = {};
        next.services.forEach((svc) => {
          perService[svc.serviceKey] = {
            status: svc.status,
            message: `${svc.summary}${
              svc.latencyMs !== null && svc.latencyMs !== undefined
                ? ` (${svc.latencyMs} ms)`
                : ''
            }`,
          };
        });
        setServiceTestFeedback(perService);
        setLastTestBanner({
          serviceKey: 'Tous les services',
          status: next.overallStatus,
          message:
            res.data?.message ||
            `Test complet terminé : ${STATUS_STYLES[next.overallStatus].label}`,
        });
      }
      onTested?.();
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message || 'Impossible de lancer le test global des services.'
      );
    } finally {
      setTestingKey(null);
    }
  };

  const overallStyle = dashboard
    ? STATUS_STYLES[dashboard.overallStatus]
    : STATUS_STYLES.ORANGE;
  const OverallIcon = overallStyle.Icon;

  return (
    <div
      id="maintenance-platform-health"
      className="bg-white rounded-3xl p-6 border border-gray-200/80 shadow-xs space-y-5"
    >
      {/* En-tête + version déployée + actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <h2 className="text-base sm:text-lg font-black text-gray-900">
              Santé de la plateforme
            </h2>
            {dashboard && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${overallStyle.badge}`}
              >
                <span className={`w-2 h-2 rounded-full ${overallStyle.dot}`} />
                <OverallIcon className="w-3.5 h-3.5" />
                <span>{dashboard.overallLabel || overallStyle.label}</span>
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500">
            État en direct de l&apos;API, de la base de données, du service SMS, de PayTech, de Cloudinary et du temps réel (WebSocket).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTestAll}
            disabled={loading || testingKey !== null}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Play className={`w-3.5 h-3.5 ${testingKey === 'ALL' ? 'animate-pulse' : ''}`} />
            <span>{testingKey === 'ALL' ? 'Test en cours...' : 'Tester tout'}</span>
          </button>
          <button
            type="button"
            onClick={loadHealth}
            disabled={loading || testingKey !== null}
            className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {/* Version déployée & date du dernier déploiement */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center gap-1.5 text-slate-500 font-bold">
            <Tag className="w-3.5 h-3.5" />
            <span>Version déployée</span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-sm font-black text-slate-900 font-mono">
              {dashboard?.deployedVersion || '...'}
            </span>
            {dashboard?.commitSha && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700 font-mono text-[10px] font-bold">
                <GitBranch className="w-3 h-3" />
                {dashboard.commitSha}
              </span>
            )}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center gap-1.5 text-slate-500 font-bold">
            <Clock className="w-3.5 h-3.5" />
            <span>Dernier déploiement</span>
          </div>
          <div className="text-sm font-black text-slate-900 mt-1">
            {dashboard?.lastDeployedAt ? formatDate(dashboard.lastDeployedAt) : '...'}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="text-slate-500 font-bold">Environnement</div>
          <div className="text-sm font-black text-purple-700 mt-1 uppercase">
            {dashboard?.environment || '...'}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="text-slate-500 font-bold">Disponibilité serveur</div>
          <div className="text-sm font-black text-slate-900 mt-1">
            {dashboard ? formatUptime(dashboard.uptimeSeconds) : '...'}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="px-2 py-0.5 rounded hover:bg-black/5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {lastTestBanner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            STATUS_STYLES[lastTestBanner.status].badge
          }`}
        >
          <span>
            Résultat du test ({lastTestBanner.serviceKey}) : {lastTestBanner.message}
          </span>
          <button
            type="button"
            onClick={() => setLastTestBanner(null)}
            className="px-2 py-0.5 rounded hover:bg-black/5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Grille des 6 services */}
      {loading && !dashboard ? (
        <div className="py-10 text-center text-xs text-gray-500 font-semibold">
          Chargement des indicateurs de santé...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(dashboard?.services || []).map((svc) => {
            const style = STATUS_STYLES[svc.status] || STATUS_STYLES.ORANGE;
            const ServiceIcon = SERVICE_ICONS[svc.serviceKey] || Server;
            const StatusIcon = style.Icon;
            const isTestingThis =
              testingKey === svc.serviceKey || testingKey === 'ALL';
            const inlineFeedback = serviceTestFeedback[svc.serviceKey];

            return (
              <div
                key={svc.serviceKey}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${style.cardBorder}`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${style.iconBox}`}
                      >
                        <ServiceIcon className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-gray-900">
                          {svc.label}
                        </h3>
                        <p className="text-[11px] text-gray-500 leading-snug">
                          {svc.description}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${style.badge}`}
                    >
                      <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                      <StatusIcon className="w-3 h-3" />
                      <span>{svc.statusLabel || style.label}</span>
                    </span>
                  </div>

                  <div className="rounded-xl bg-white/85 border border-gray-200/70 p-2.5 space-y-1">
                    <div className="text-xs font-bold text-gray-900">
                      {svc.summary}
                    </div>
                    <div className="text-[11px] text-gray-600 break-words">
                      {svc.detail}
                    </div>
                  </div>

                  {inlineFeedback && (
                    <div
                      className={`rounded-xl px-2.5 py-2 border text-[11px] font-bold ${
                        STATUS_STYLES[inlineFeedback.status].badge
                      }`}
                    >
                      Dernier test : {inlineFeedback.message}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-200/60">
                  <div className="text-[11px] text-gray-500 space-y-0.5">
                    <div>
                      Latence :{' '}
                      <span className="font-bold text-gray-800">
                        {svc.latencyMs !== null && svc.latencyMs !== undefined
                          ? `${svc.latencyMs} ms`
                          : '—'}
                      </span>
                    </div>
                    <div>
                      {svc.lastTestedAt
                        ? `Testé : ${formatDate(svc.lastTestedAt)}`
                        : `Vérifié : ${formatDate(svc.lastCheckedAt)}`}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={testingKey !== null}
                    onClick={() => handleTestService(svc.serviceKey)}
                    className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-gray-100 border border-gray-300 text-gray-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-2xs"
                  >
                    <Play
                      className={`w-3 h-3 ${isTestingThis ? 'animate-pulse text-purple-700' : ''}`}
                    />
                    <span>{isTestingThis ? 'Test...' : 'Tester'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
