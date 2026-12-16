/**
 * Modale d'Action Administration : UserDetailModal
 * 
 * Permet aux modérateurs et administrateurs d'exécuter des actions ciblées (UserDetailModal).
 */

import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { AdminUserDetail } from '../../../types';
import { useModalDismiss } from '../../../hooks/useModalDismiss';

interface UserDetailModalProps {
  userDetail: AdminUserDetail | null;
  onClose: () => void;
  formatPrice: (price?: number | null) => string;
}

export const UserDetailModal: React.FC<UserDetailModalProps> = ({
  userDetail,
  onClose,
  formatPrice,
}) => {
  useModalDismiss(Boolean(userDetail), onClose);
  if (!userDetail || typeof document === 'undefined') return null;

  const {
    user,
    products = [],
    purchases = [],
    sales = [],
    totalEarned = 0,
  } = userDetail;

  const roleLabel =
    user.role === 'ROLE_ADMIN'
      ? 'Administrateur'
      : user.role === 'ROLE_COLLABORATOR'
      ? 'Collaborateur'
      : 'Membre';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-2xl w-full border border-gray-150 shadow-2xl max-h-[85vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-gray-150 px-6 py-4 sm:px-7 shrink-0 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-700 font-black text-lg flex items-center justify-center border border-purple-200 shrink-0">
              {(user.firstName || user.fullName || 'U').charAt(0).toUpperCase()}
              {user.lastName?.charAt(0) || ''}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-black text-gray-900 truncate">
                  {user.fullName || `${user.firstName || ''} ${user.lastName || ''}`.trim()}
                </h3>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    user.isSuspended
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {user.isSuspended ? 'Bloqué' : 'Actif'}
                </span>
              </div>
              <p className="text-xs text-gray-500 truncate">
                {user.phone} • {roleLabel}
                {user.city ? ` • ${user.city}` : ''}
              </p>
              {user.email && (
                <p className="text-[11px] text-gray-400 truncate">{user.email}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 text-gray-400 hover:text-gray-700 rounded-xl hover:bg-gray-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 sm:p-7 overflow-y-auto space-y-6">
          {/* Statistiques clés utilisateur */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 bg-gray-50 rounded-2xl border border-gray-200/60">
              <span className="text-[10px] text-gray-400 block font-bold uppercase">Annonces</span>
              <span className="text-lg font-black text-gray-900">{products.length}</span>
            </div>
            <div className="p-3 bg-gray-50 rounded-2xl border border-gray-200/60">
              <span className="text-[10px] text-gray-400 block font-bold uppercase">Achats</span>
              <span className="text-lg font-black text-gray-900">{purchases.length}</span>
            </div>
            <div className="p-3 bg-gray-50 rounded-2xl border border-gray-200/60">
              <span className="text-[10px] text-gray-400 block font-bold uppercase">Ventes</span>
              <span className="text-lg font-black text-gray-900">{sales.length}</span>
            </div>
            <div className="p-3 bg-gray-50 rounded-2xl border border-gray-200/60">
              <span className="text-[10px] text-gray-400 block font-bold uppercase">Gains Nets</span>
              <span className="text-sm font-black text-purple-700">{formatPrice(totalEarned)}</span>
            </div>
          </div>

          {/* Annonces publiées par cet utilisateur */}
          <div className="space-y-3">
            <h4 className="text-xs font-black text-gray-900 uppercase tracking-wider">
              Articles publiés ({products.length})
            </h4>
            <div className="divide-y divide-gray-100 max-h-48 overflow-y-auto">
              {products.length === 0 ? (
                <p className="text-xs text-gray-400 py-3">Aucun article publié par cet utilisateur.</p>
              ) : (
                products.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between text-xs gap-3">
                    <span className="font-bold text-gray-800 truncate">{p.title}</span>
                    <span className="text-purple-700 font-black shrink-0">{formatPrice(p.price)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 sm:px-7 border-t border-gray-150 bg-white flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-2xl bg-gray-100 text-gray-700 text-xs font-bold hover:bg-gray-200 cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
