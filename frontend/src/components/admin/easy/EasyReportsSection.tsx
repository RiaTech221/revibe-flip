import React, { useState } from 'react';
import { CheckCircle, ArrowRight } from 'lucide-react';
import { InfoHoverButton } from './InfoHoverButton';

interface EasyReportsSectionProps {
  reports: any[];
  onOpenReportModal: (report: any) => void;
  formatDate: (dateStr?: string) => string;
}

export const EasyReportsSection: React.FC<EasyReportsSectionProps> = ({
  reports,
  onOpenReportModal,
  formatDate,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'RESOLVED'>('ALL');

  const filteredReports = reports.filter((r) => {
    if (filter === 'PENDING') return r.status === 'PENDING';
    if (filter === 'RESOLVED') return r.status === 'RESOLVED' || r.status === 'DISMISSED';
    return true;
  });

  const pendingCount = reports.filter((r) => r.status === 'PENDING').length;

  return (
    <div className="space-y-3 animate-fadeIn">
      {/* 1. BARRE D'EN-TÊTE COMPACTE : TITRE + STATUT + FILTRES */}
      <div className="bg-white rounded-2xl px-4 py-3 border border-gray-200/80 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base sm:text-lg font-black text-gray-900">
            Signalements
          </h2>
          <InfoHoverButton
            align="left"
            title="Traitement des signalements"
            text="Examinez les signalements ouverts par les utilisateurs sur une annonce ou un membre, puis prenez une décision (les litiges financiers de commandes payées se gèrent dans Comptabilité avancée)."
          />
          <span
            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border ${
              pendingCount > 0
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
          >
            {pendingCount > 0 ? `${pendingCount} à traiter` : 'Aucun signalement en attente'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-gray-100 p-0.5 rounded-xl text-xs font-bold">
          <button
            type="button"
            onClick={() => setFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
              filter === 'ALL' ? 'bg-white text-purple-700 shadow-xs' : 'text-gray-600'
            }`}
          >
            Toutes ({reports.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('PENDING')}
            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
              filter === 'PENDING' ? 'bg-white text-amber-700 shadow-xs' : 'text-gray-600'
            }`}
          >
            À traiter ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('RESOLVED')}
            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
              filter === 'RESOLVED' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-600'
            }`}
          >
            Réglés / Fermés ({reports.length - pendingCount})
          </button>
        </div>
      </div>

      {/* 2. TABLEAU DES LITIGES */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        {filteredReports.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            <h4 className="text-sm font-bold text-gray-800">Aucun signalement dans cette liste</h4>
          </div>
        ) : (
          <>
            {/* Vue cartes mobile (< md) */}
            <div className="md:hidden divide-y divide-gray-100">
              {filteredReports.map((rep) => {
                const isResolved = rep.status === 'RESOLVED';
                const isDismissed = rep.status === 'DISMISSED';

                let statusBadge = {
                  text: 'À traiter',
                  bg: 'bg-amber-100 text-amber-800',
                };
                if (isResolved) {
                  statusBadge = { text: 'Résolu', bg: 'bg-emerald-100 text-emerald-800' };
                } else if (isDismissed) {
                  statusBadge = { text: 'Classé', bg: 'bg-gray-100 text-gray-700' };
                }

                return (
                  <div
                    key={`mobile-rep-${rep.id}`}
                    onClick={() => onOpenReportModal(rep)}
                    className="p-4 space-y-2.5 hover:bg-purple-50/30 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-black text-gray-900">Signalement {rep.id}</p>
                        <p className="text-[11px] text-gray-400">{formatDate(rep.createdAt)}</p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${statusBadge.bg}`}>
                        {statusBadge.text}
                      </span>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-gray-900">
                        {rep.reasonLabel || rep.reason || 'Signalement'}
                      </p>
                      <p className="text-[11px] text-gray-500 line-clamp-2 mt-0.5">
                        {rep.details || 'Aucune description fournie.'}
                      </p>
                    </div>

                    <div className="text-[11px] text-gray-600">
                      Par{' '}
                      <strong className="text-gray-800">
                        {rep.reporter?.fullName ||
                          rep.reporter?.firstName ||
                          rep.reporterName ||
                          rep.reporterPhone ||
                          'Utilisateur'}
                      </strong>{' '}
                      &rarr;{' '}
                      <span className="text-purple-700 font-semibold">
                        {rep.reportedProduct
                          ? rep.reportedProduct.title
                          : rep.reportedUser
                          ? rep.reportedUser.fullName || rep.reportedUser.firstName
                          : '-'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenReportModal(rep);
                      }}
                      className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Décider</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Vue tableau desktop (>= md) */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Signalement</th>
                  <th className="px-4 py-3">Motif &amp; Détail</th>
                  <th className="px-4 py-3">Auteur / Cible</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredReports.map((rep) => {
                  const isResolved = rep.status === 'RESOLVED';
                  const isDismissed = rep.status === 'DISMISSED';

                  let statusBadge = {
                    text: 'À traiter',
                    bg: 'bg-amber-100 text-amber-800',
                  };
                  if (isResolved) {
                    statusBadge = { text: 'Résolu', bg: 'bg-emerald-100 text-emerald-800' };
                  } else if (isDismissed) {
                    statusBadge = { text: 'Classé', bg: 'bg-gray-100 text-gray-700' };
                  }

                  return (
                    <tr
                      key={rep.id}
                      onClick={() => onOpenReportModal(rep)}
                      className="hover:bg-purple-50/40 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-black text-gray-900">Signalement {rep.id}</div>
                        <div className="text-[11px] text-gray-400">{formatDate(rep.createdAt)}</div>
                      </td>

                      <td className="px-4 py-3 max-w-xs">
                        <div className="font-bold text-gray-900 truncate">
                          {rep.reasonLabel || rep.reason || 'Signalement'}
                        </div>
                        <div className="text-[11px] text-gray-500 truncate">
                          {rep.details || 'Aucune description fournie.'}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-gray-800 font-semibold">
                          {rep.reporter?.fullName ||
                            rep.reporter?.firstName ||
                            rep.reporterName ||
                            rep.reporterPhone ||
                            'Utilisateur'}
                        </div>
                        <div className="text-[11px] text-purple-700">
                          {rep.reportedProduct
                            ? rep.reportedProduct.title
                            : rep.reportedUser
                            ? rep.reportedUser.fullName || rep.reportedUser.firstName
                            : '-'}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${statusBadge.bg}`}>
                          {statusBadge.text}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenReportModal(rep);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Décider</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
