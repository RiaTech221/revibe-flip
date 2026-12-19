import React, { useState } from 'react';
import {
  Users,
  Search,
  UserCheck,
  UserX,
  UserPlus,
  Pencil,
  Trash2,
  Eye,
} from 'lucide-react';
import { User } from '../../../types';
import { InfoHoverButton } from './InfoHoverButton';
import { EasyUserFormModal, MemberFormData } from './EasyUserFormModal';

interface EasyUsersSectionProps {
  users: User[];
  onToggleSuspend: (userId: number, currentSuspended: boolean) => void;
  onViewUserDetail: (userId: number) => void;
  onCreateUser: (data: MemberFormData) => Promise<void>;
  onUpdateUser: (userId: number, data: MemberFormData) => Promise<void>;
  onDeleteUser: (user: User) => void;
  currentUser: User | null;
}

export const EasyUsersSection: React.FC<EasyUsersSectionProps> = ({
  users,
  onToggleSuspend,
  onViewUserDetail,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  currentUser,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED' | 'ADMIN'>('ALL');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filteredUsers = users.filter((u) => {
    const isSuspended = Boolean(u.isSuspended);
    const isAdmin = u.role === 'ROLE_ADMIN';

    if (filter === 'ACTIVE' && isSuspended) return false;
    if (filter === 'SUSPENDED' && !isSuspended) return false;
    if (filter === 'ADMIN' && !isAdmin) return false;

    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      (u.firstName && u.firstName.toLowerCase().includes(term)) ||
      (u.lastName && u.lastName.toLowerCase().includes(term)) ||
      (u.fullName && u.fullName.toLowerCase().includes(term)) ||
      u.phone.includes(term) ||
      (u.email && u.email.toLowerCase().includes(term)) ||
      (u.city && u.city.toLowerCase().includes(term))
    );
  });

  const openCreateModal = () => {
    setEditingUser(null);
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (u: User) => {
    setEditingUser(u);
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleFormSubmit = async (data: MemberFormData) => {
    setFormLoading(true);
    setFormError(null);
    try {
      if (editingUser) {
        await onUpdateUser(editingUser.id, data);
      } else {
        await onCreateUser(data);
      }
      setIsFormOpen(false);
      setEditingUser(null);
    } catch (err: any) {
      setFormError(
        err?.response?.data?.message ||
          err?.message ||
          "Une erreur est survenue lors de l'enregistrement du membre."
      );
    } finally {
      setFormLoading(false);
    }
  };

  return (
    <div className="space-y-3 animate-fadeIn">
      {/* 1. BARRE D'EN-TÊTE COMPACTE : TITRE + RECHERCHE + FILTRES + AJOUT */}
      <div className="bg-white rounded-2xl px-4 py-3 border border-gray-200/80 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 shrink-0">
          <h2 className="text-base sm:text-lg font-black text-gray-900">Membres</h2>
          <InfoHoverButton
            align="left"
            title="Gestion des membres"
            text="Consultez, ajoutez, modifiez, bloquez ou supprimez les membres. Cliquez sur une ligne pour voir son profil complet et son activité."
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
          <div className="relative w-full sm:w-80 lg:w-96">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par nom, téléphone, email, ville..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-gray-100 p-0.5 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                filter === 'ALL' ? 'bg-white text-purple-700 shadow-xs' : 'text-gray-600'
              }`}
            >
              Tous ({users.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('ACTIVE')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                filter === 'ACTIVE' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-600'
              }`}
            >
              Actifs
            </button>
            <button
              type="button"
              onClick={() => setFilter('SUSPENDED')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                filter === 'SUSPENDED' ? 'bg-white text-rose-700 shadow-xs' : 'text-gray-600'
              }`}
            >
              Bloqués
            </button>
            <button
              type="button"
              onClick={() => setFilter('ADMIN')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                filter === 'ADMIN' ? 'bg-white text-purple-700 shadow-xs' : 'text-gray-600'
              }`}
            >
              Admins
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="w-full sm:w-auto justify-center h-10 px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black inline-flex items-center gap-2 transition-colors cursor-pointer shadow-xs shrink-0 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>Ajouter un membre</span>
          </button>
        </div>
      </div>

      {/* 2. TABLEAU SIMPLE & UTILISABLE DES MEMBRES */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        {filteredUsers.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <h4 className="text-sm font-bold text-gray-800">Aucun membre trouvé</h4>
          </div>
        ) : (
          <>
            {/* Vue cartes mobile (< md) */}
            <div className="md:hidden divide-y divide-gray-100">
              {filteredUsers.map((u) => {
                const isSuspended = Boolean(u.isSuspended);
                const isAdmin = u.role === 'ROLE_ADMIN';
                const isCollab = u.role === 'ROLE_COLLABORATOR';
                const isMe = currentUser?.id === u.id;

                return (
                  <div
                    key={`mobile-user-${u.id}`}
                    onClick={() => onViewUserDetail(u.id)}
                    className="p-4 space-y-3 hover:bg-purple-50/30 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-purple-700 text-white font-black text-xs flex items-center justify-center shrink-0">
                          {(u.firstName?.[0] || u.fullName?.[0] || 'M').toUpperCase()}
                          {(u.lastName?.[0] || '').toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-gray-900 flex items-center gap-1.5 flex-wrap">
                            <span className="truncate">{u.fullName || `${u.firstName} ${u.lastName}`}</span>
                            {isMe && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                Vous
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-gray-500">
                            {u.phone} • {u.city || 'Dakar'}
                          </p>
                        </div>
                      </div>

                      {isSuspended ? (
                        <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                          <UserX className="w-3 h-3" />
                          <span>Bloqué</span>
                        </span>
                      ) : (
                        <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          <UserCheck className="w-3 h-3" />
                          <span>Actif</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      {isAdmin ? (
                        <span className="font-bold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700">
                          Administrateur
                        </span>
                      ) : u.role === 'ROLE_FINANCIAL_MANAGER' ? (
                        <span className="font-bold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800">
                          Gestionnaire Financier
                        </span>
                      ) : isCollab ? (
                        <span className="font-bold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700">
                          Collaborateur
                        </span>
                      ) : (
                        <span className="font-bold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700">
                          Membre
                        </span>
                      )}
                      {u.email && <span className="text-gray-400 truncate max-w-[180px]">{u.email}</span>}
                    </div>

                    <div
                      className="flex items-center gap-2 pt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onViewUserDetail(u.id)}
                        className="min-h-[40px] flex-1 px-3 py-2 rounded-xl bg-gray-100 hover:bg-purple-100 text-gray-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                        <span>Voir</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        className="min-h-[40px] flex-1 px-3 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                        <span>Modifier</span>
                      </button>
                      {!isMe && !isAdmin && (
                        <button
                          type="button"
                          onClick={() => onToggleSuspend(u.id, isSuspended)}
                          title={isSuspended ? 'Débloquer ce compte' : 'Bloquer ce compte'}
                          aria-label={isSuspended ? 'Débloquer ce compte' : 'Bloquer ce compte'}
                          className={`min-h-[40px] px-3 py-2 rounded-xl inline-flex items-center justify-center cursor-pointer ${
                            isSuspended
                              ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                              : 'bg-amber-50 hover:bg-amber-100 text-amber-700'
                          }`}
                        >
                          {isSuspended ? <UserCheck className="w-4 h-4" /> : <UserX className="w-4 h-4" />}
                        </button>
                      )}
                      {!isMe && (
                        <button
                          type="button"
                          onClick={() => onDeleteUser(u)}
                          title="Supprimer le membre"
                          aria-label="Supprimer le membre"
                          className="min-h-[40px] px-3 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Vue tableau desktop (>= md) */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Membre</th>
                  <th className="px-4 py-3">Rôle</th>
                  <th className="px-4 py-3">Téléphone &amp; E-mail</th>
                  <th className="px-4 py-3">Ville</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredUsers.map((u) => {
                  const isSuspended = Boolean(u.isSuspended);
                  const isAdmin = u.role === 'ROLE_ADMIN';
                  const isCollab = u.role === 'ROLE_COLLABORATOR';
                  const isMe = currentUser?.id === u.id;

                  return (
                    <tr
                      key={u.id}
                      onClick={() => onViewUserDetail(u.id)}
                      className="hover:bg-purple-50/40 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-purple-700 text-white font-black text-xs flex items-center justify-center shrink-0">
                            {(u.firstName?.[0] || u.fullName?.[0] || 'M').toUpperCase()}
                            {(u.lastName?.[0] || '').toUpperCase()}
                          </div>
                          <div>
                            <div className="font-bold text-gray-900 flex items-center gap-1.5">
                              <span>{u.fullName || `${u.firstName} ${u.lastName}`}</span>
                              {isMe && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                  Vous
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {isAdmin ? (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700">
                            Administrateur
                          </span>
                        ) : u.role === 'ROLE_FINANCIAL_MANAGER' ? (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800">
                            Gestionnaire Financier
                          </span>
                        ) : isCollab ? (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700">
                            Collaborateur
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700">
                            Membre
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-gray-900">{u.phone}</div>
                        <div className="text-[11px] text-gray-400">{u.email || '-'}</div>
                      </td>

                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                        {u.city || 'Dakar'}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {isSuspended ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[11px] font-bold">
                            <UserX className="w-3 h-3" />
                            <span>Bloqué</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                            <UserCheck className="w-3 h-3" />
                            <span>Actif</span>
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center justify-end gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onViewUserDetail(u.id);
                            }}
                            title="Voir les détails"
                            aria-label="Voir les détails"
                            className="p-2 rounded-xl bg-gray-100 hover:bg-purple-100 text-gray-600 hover:text-purple-700 transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(u);
                            }}
                            title="Modifier le membre"
                            aria-label="Modifier le membre"
                            className="p-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>

                          {!isMe && !isAdmin && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleSuspend(u.id, isSuspended);
                              }}
                              title={isSuspended ? 'Débloquer ce compte' : 'Bloquer ce compte'}
                              aria-label={isSuspended ? 'Débloquer ce compte' : 'Bloquer ce compte'}
                              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                                isSuspended
                                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                                  : 'bg-amber-50 hover:bg-amber-100 text-amber-700'
                              }`}
                            >
                              {isSuspended ? (
                                <UserCheck className="w-4 h-4" />
                              ) : (
                                <UserX className="w-4 h-4" />
                              )}
                            </button>
                          )}

                          {!isMe && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteUser(u);
                              }}
                              title="Supprimer le membre"
                              aria-label="Supprimer le membre"
                              className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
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
          </>
        )}
      </div>

      {/* 3. MODALE AJOUT / MODIFICATION MEMBRE */}
      <EasyUserFormModal
        isOpen={isFormOpen}
        editingUser={editingUser}
        loading={formLoading}
        error={formError}
        onClose={() => {
          if (!formLoading) {
            setIsFormOpen(false);
            setEditingUser(null);
            setFormError(null);
          }
        }}
        onSubmit={handleFormSubmit}
      />
    </div>
  );
};
