import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, UserPlus, Edit3 } from 'lucide-react';
import { User } from '../../../types';
import { useModalDismiss } from '../../../hooks/useModalDismiss';

export interface MemberFormData {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  role: 'ROLE_USER' | 'ROLE_ADMIN' | 'ROLE_FINANCIAL_MANAGER';
  password: string;
}

interface EasyUserFormModalProps {
  isOpen: boolean;
  editingUser: User | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (data: MemberFormData) => Promise<void>;
}

export const EasyUserFormModal: React.FC<EasyUserFormModalProps> = ({
  isOpen,
  editingUser,
  loading,
  error,
  onClose,
  onSubmit,
}) => {
  useModalDismiss(isOpen, () => {
    if (!loading) onClose();
  });
  const [form, setForm] = useState<MemberFormData>({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    city: 'Dakar',
    address: '',
    role: 'ROLE_USER',
    password: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    if (editingUser) {
      setForm({
        firstName: editingUser.firstName || '',
        lastName: editingUser.lastName || '',
        phone: editingUser.phone || '',
        email: editingUser.email || '',
        city: editingUser.city || 'Dakar',
        address: editingUser.address || '',
        role:
          editingUser.role === 'ROLE_ADMIN'
            ? 'ROLE_ADMIN'
            : editingUser.role === 'ROLE_FINANCIAL_MANAGER'
            ? 'ROLE_FINANCIAL_MANAGER'
            : 'ROLE_USER',
        password: '',
      });
    } else {
      setForm({
        firstName: '',
        lastName: '',
        phone: '',
        email: '',
        city: 'Dakar',
        address: '',
        role: 'ROLE_USER',
        password: '',
      });
    }
  }, [isOpen, editingUser]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isEditing = Boolean(editingUser);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit(form);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-lg w-full border border-gray-200 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 sm:px-7 sm:py-5 shrink-0 bg-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
              {isEditing ? <Edit3 className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-gray-900">
                {isEditing ? 'Modifier le membre' : 'Ajouter un membre'}
              </h3>
              <p className="text-xs text-gray-500">
                {isEditing ? editingUser?.fullName : 'Créer un compte actif immédiatement'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 sm:p-7 space-y-4">
          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 mb-1">Prénom *</label>
              <input
                type="text"
                required
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                placeholder="Ex: Aminata"
                className="w-full h-10 px-3.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Nom *</label>
              <input
                type="text"
                required
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                placeholder="Ex: Diallo"
                className="w-full h-10 px-3.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 mb-1">Téléphone *</label>
              <input
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+221771234567"
                className="w-full h-10 px-3.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">E-mail</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="membre@exemple.com"
                className="w-full h-10 px-3.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 mb-1">Ville</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Dakar"
                className="w-full h-10 px-3.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Rôle</label>
              <select
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as 'ROLE_USER' | 'ROLE_ADMIN' | 'ROLE_FINANCIAL_MANAGER' })
                }
                className="w-full h-10 px-3.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 font-bold focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
              >
                <option value="ROLE_USER">Membre (Acheteur / Vendeur)</option>
                <option value="ROLE_FINANCIAL_MANAGER">Gestionnaire Financier</option>
                <option value="ROLE_ADMIN">Administrateur</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-gray-700 mb-1">Adresse</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Quartier, rue..."
              className="w-full h-10 px-3.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="block font-bold text-gray-700 mb-1">
              {isEditing ? 'Nouveau mot de passe (optionnel)' : 'Mot de passe *'}
            </label>
            <input
              type="password"
              required={!isEditing}
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={
                isEditing
                  ? 'Laisser vide pour conserver le mot de passe actuel'
                  : 'Min. 8 car. (majuscule, minuscule, chiffre)'
              }
              className="w-full h-10 px-3.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black disabled:opacity-50 cursor-pointer"
            >
              {loading
                ? 'Enregistrement...'
                : isEditing
                ? 'Enregistrer les modifications'
                : 'Créer le membre'}
            </button>
          </div>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
};
