/**
 * Composant Modale de Confirmation ReVibe FliP
 *
 * Remplace les boîtes de dialogue natives du navigateur (window.confirm)
 * par une fenêtre modale cohérente avec le design system de la plateforme.
 * Basée sur le Modal partagé : fermeture via croix, Échap et clic extérieur.
 */

import React from 'react';
import { AlertTriangle, Trash2, CheckCircle } from 'lucide-react';
import { Modal } from './Modal';

export type ConfirmVariant = 'danger' | 'warning' | 'primary';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  variant = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}) => {
  const iconContainerClass =
    variant === 'danger'
      ? 'bg-rose-50 text-rose-600'
      : variant === 'warning'
      ? 'bg-amber-50 text-amber-600'
      : 'bg-purple-50 text-purple-700';

  const confirmButtonClass =
    variant === 'danger'
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : variant === 'warning'
      ? 'bg-amber-600 hover:bg-amber-700 text-white'
      : 'bg-purple-700 hover:bg-purple-800 text-white';

  const Icon =
    variant === 'danger'
      ? Trash2
      : variant === 'warning'
      ? AlertTriangle
      : CheckCircle;

  const handleClose = () => {
    if (!loading) onCancel();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      icon={
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${iconContainerClass}`}>
          <Icon className="w-5 h-5" />
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs shadow-xs transition-colors cursor-pointer disabled:opacity-50 ${confirmButtonClass}`}
          >
            {loading ? 'Traitement...' : confirmLabel}
          </button>
        </div>
      }
    >
      <p className="text-xs text-gray-600 leading-relaxed">{message}</p>
    </Modal>
  );
};
