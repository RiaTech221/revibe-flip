import React, { useState, useEffect, useCallback } from 'react';
import {
  Bot,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { ContactBotOverview } from '../../types';
import { adminApi } from '../../services/adminService';
import { usePlatformStatus } from '../../context/PlatformStatusContext';

interface AdminContactBotCardProps {
  formatDate: (dateStr?: string) => string;
  onUpdated?: () => void;
}

const TYPE_LABELS: Record<string, { label: string; badge: string }> = {
  PHONE: { label: 'Téléphone', badge: 'bg-purple-100 text-purple-800 border-purple-200' },
  EMAIL: { label: 'Email', badge: 'bg-sky-100 text-sky-800 border-sky-200' },
  LINK: { label: 'Lien externe', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  MULTIPLE: { label: 'Multiple', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
};

export const AdminContactBotCard: React.FC<AdminContactBotCardProps> = ({
  formatDate,
  onUpdated,
}) => {
  const { refreshStatus } = usePlatformStatus();
  const [overview, setOverview] = useState<ContactBotOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadOverview = useCallback(async (type = typeFilter, query = searchQuery) => {
    setLoading(true);
    try {
      const res = await adminApi.getContactBotOverview({
        type: type !== 'ALL' ? type : undefined,
        query: query.trim() || undefined,
      });
      if (res.data?.data) {
        setOverview(res.data.data);
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Impossible de charger les données du bot de masquage.',
      });
    } finally {
      setLoading(false);
    }
  }, [typeFilter, searchQuery]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleToggle = async () => {
    if (!overview || toggling) return;
    const nextEnabled = !overview.enabled;
    setToggling(true);
    setFeedback(null);
    try {
      const res = await adminApi.toggleContactBot(nextEnabled);
      if (res.data?.data) {
        setOverview(res.data.data);
      }
      await refreshStatus();
      setFeedback({
        type: 'success',
        message:
          res.data?.message ||
          (nextEnabled
            ? 'Bot de masquage des coordonnées activé.'
            : 'Bot de masquage des coordonnées désactivé.'),
      });
      onUpdated?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Erreur lors du changement de statut du bot.',
      });
    } finally {
      setToggling(false);
    }
  };

  const events = overview?.recentEvents || [];

  return (
    <div className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-gray-900">
              Bot de détection &amp; masquage des coordonnées (Messagerie)
            </h2>
            <p className="text-[11px] text-gray-500">
              Détecte automatiquement les numéros, emails et liens WhatsApp envoyés en discussion et les remplace par « numéro masqué ».
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={overview?.enabled ?? true}
            disabled={toggling || loading}
            onClick={handleToggle}
            className={`px-3.5 py-1.5 rounded-full text-xs font-black inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 ${
              overview?.enabled
                ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-200'
                : 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
            }`}
          >
            {overview?.enabled ? (
              <ShieldCheck className="w-3.5 h-3.5" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5" />
            )}
            <span>{toggling ? 'Mise à jour...' : overview?.enabled ? 'Bot actif' : 'Bot désactivé'}</span>
          </button>

          <button
            type="button"
            onClick={() => loadOverview()}
            disabled={loading}
            className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer disabled:opacity-50"
            title="Actualiser le journal du bot"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="p-6 space-y-4 text-xs">
        {feedback && (
          <div
            role="status"
            className={`px-4 py-3 rounded-2xl border font-bold flex items-center gap-2 ${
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

        {/* Compteurs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="p-3 rounded-2xl bg-slate-50 border border-gray-200/80">
            <div className="text-[11px] font-bold text-gray-500">Total interceptions</div>
            <div className="text-lg font-black text-purple-700 mt-0.5">
              {overview?.totalEvents ?? 0}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 border border-gray-200/80">
            <div className="text-[11px] font-bold text-gray-500">Dernières 24 heures</div>
            <div className="text-lg font-black text-gray-900 mt-0.5">
              {overview?.eventsLast24h ?? 0}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 border border-gray-200/80">
            <div className="text-[11px] font-bold text-gray-500">Utilisateurs interceptés</div>
            <div className="text-lg font-black text-gray-900 mt-0.5">
              {overview?.uniqueSendersCount ?? 0}
            </div>
          </div>
        </div>

        {/* Filtres */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par nom, téléphone ou contenu..."
              className="w-full h-9 pl-8 pr-3 rounded-xl bg-gray-50 border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 px-3 rounded-xl bg-gray-50 border border-gray-200 text-xs font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-600"
          >
            <option value="ALL">Tous les types</option>
            <option value="PHONE">Téléphone</option>
            <option value="EMAIL">Email</option>
            <option value="LINK">Lien externe</option>
            <option value="MULTIPLE">Multiple</option>
          </select>
        </div>

        {/* Journal des détections */}
        {events.length === 0 ? (
          <div className="p-6 rounded-2xl bg-gray-50 border border-gray-200/70 text-center text-gray-500 font-medium">
            Aucune tentative d&apos;envoi de coordonnées détectée pour le moment.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-200/80">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 text-[11px] uppercase tracking-wider text-gray-500 font-black border-b border-gray-200/80">
                  <th className="px-3.5 py-2.5">Date</th>
                  <th className="px-3.5 py-2.5">Expéditeur</th>
                  <th className="px-3.5 py-2.5">Type</th>
                  <th className="px-3.5 py-2.5">Message reçu (original)</th>
                  <th className="px-3.5 py-2.5">Message transmis (masqué)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {events.map((ev) => {
                  const typeMeta = TYPE_LABELS[ev.detectionType] || {
                    label: ev.detectionType,
                    badge: 'bg-gray-100 text-gray-700 border-gray-200',
                  };
                  return (
                    <tr key={ev.id} className="hover:bg-purple-50/20">
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-[11px] text-gray-500">
                        {formatDate(ev.createdAt)}
                        {ev.conversationId ? (
                          <div className="text-[10px] text-gray-400">
                            Discussion {ev.conversationId}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-bold text-gray-900">{ev.senderName}</div>
                        <div className="text-[11px] text-gray-500">
                          {ev.senderPhone || ''}
                          {ev.recipientName ? ` → ${ev.recipientName}` : ''}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${typeMeta.badge}`}>
                          {typeMeta.label} ({ev.matchCount})
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 max-w-[220px] truncate text-rose-700 font-medium" title={ev.originalExcerpt || ''}>
                        {ev.originalExcerpt || '—'}
                      </td>
                      <td className="px-3.5 py-2.5 max-w-[220px] truncate text-emerald-800 font-medium" title={ev.maskedContent || ''}>
                        {ev.maskedContent || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
