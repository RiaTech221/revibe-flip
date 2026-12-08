/**
 * Section de Gestion Admin & Mainteneur : AdminAuditSection
 *
 * Journal d'audit unifié présentant les actions effectuées dans les espaces
 * Administrateur et Mainteneur, avec filtrage par espace et recherche textuelle.
 */

import React from 'react';
import { History, Search, Shield, Wrench } from 'lucide-react';
import { AdminActionLog } from '../../types';

interface AdminAuditSectionProps {
  auditLogs: AdminActionLog[];
  auditPage: number;
  auditTotalPages: number;
  auditTotalElements: number;
  auditSpaceFilter: 'ALL' | 'ADMIN' | 'MAINTAINER';
  setAuditSpaceFilter: (space: 'ALL' | 'ADMIN' | 'MAINTAINER') => void;
  auditSearch: string;
  setAuditSearch: (query: string) => void;
  setAuditPage: (page: number) => void;
  formatDate: (dateStr?: string) => string;
  renderPagination: (
    currentPage: number,
    totalPages: number,
    totalElements: number,
    onPageChange: (page: number) => void
  ) => React.ReactNode;
}

export const AdminAuditSection: React.FC<AdminAuditSectionProps> = ({
  auditLogs,
  auditPage,
  auditTotalPages,
  auditTotalElements,
  auditSpaceFilter,
  setAuditSpaceFilter,
  auditSearch,
  setAuditSearch,
  setAuditPage,
  formatDate,
  renderPagination,
}) => {
  const resolveSpace = (log: AdminActionLog): 'ADMIN' | 'MAINTAINER' => {
    if (log.space === 'MAINTAINER' || log.space === 'ADMIN') return log.space;
    if (log.actionType?.startsWith('MAINTENANCE_') || log.actionType === 'PLATFORM_STATUS_UPDATE') {
      return 'MAINTAINER';
    }
    return 'ADMIN';
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-150 shadow-sm space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
              <History className="w-5 h-5 text-purple-700" />
              <span>Journal d&apos;Audit (Espace Admin &amp; Mainteneur)</span>
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Traçabilité unifiée des actions d&apos;administration, incidents mainteneur, alertes et configurations critiques.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-gray-100 p-1 text-xs font-bold">
              {(
                [
                  { id: 'ALL', label: 'Tous' },
                  { id: 'ADMIN', label: 'Espace Admin' },
                  { id: 'MAINTAINER', label: 'Espace Mainteneur' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setAuditSpaceFilter(tab.id);
                    setAuditPage(0);
                  }}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    auditSpaceFilter === tab.id
                      ? 'bg-white text-gray-900 shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => {
                  setAuditSearch(e.target.value);
                  setAuditPage(0);
                }}
                placeholder="Rechercher action, cible, auteur..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-gray-200 text-xs focus:ring-2 focus:ring-purple-500 outline-none w-56"
              />
            </div>
          </div>
        </div>

        <div className="divide-y divide-gray-100">
          {auditLogs.length === 0 ? (
            <div className="text-center py-8 text-gray-400 text-xs">
              Aucune action d&apos;audit enregistrée pour ces critères.
            </div>
          ) : (
            auditLogs.map((log) => {
              const space = resolveSpace(log);
              return (
                <div
                  key={log.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-black ${
                        space === 'MAINTAINER'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                      }`}
                    >
                      {space === 'MAINTAINER' ? (
                        <Wrench className="w-3 h-3" />
                      ) : (
                        <Shield className="w-3 h-3" />
                      )}
                      <span>{space === 'MAINTAINER' ? 'Mainteneur' : 'Admin'}</span>
                    </span>

                    <span
                      className={`font-black px-2 py-0.5 rounded-md border text-[11px] ${
                        log.actionType.includes('SECURITY')
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-purple-50 text-purple-700 border-purple-100'
                      }`}
                    >
                      {log.actionType}
                    </span>

                    {log.targetType && (
                      <span className="text-[11px] font-mono text-gray-500">
                        {log.targetType} {log.targetId || ''}
                      </span>
                    )}

                    <span className="text-gray-800 font-medium">{log.details}</span>
                  </div>
                  <div className="text-[11px] text-gray-400 text-right shrink-0">
                    {log.adminName} • {formatDate(log.createdAt)}
                  </div>
                </div>
              );
            })
          )}
          {renderPagination(auditPage, auditTotalPages, auditTotalElements, setAuditPage)}
        </div>
      </div>
    </div>
  );
};
