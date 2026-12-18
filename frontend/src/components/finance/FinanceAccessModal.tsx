import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck, Wallet, X } from 'lucide-react';
import { unlockAdminFinanceAccess } from '../../utils/financeAccess';

interface FinanceCodeFormProps {
  inputId: string;
  submitLabel: string;
  onSuccess: () => void;
  onCancel?: () => void;
  cancelTo?: string;
  cancelLabel?: string;
}

const FinanceCodeForm: React.FC<FinanceCodeFormProps> = ({
  inputId,
  submitLabel,
  onSuccess,
  onCancel,
  cancelTo,
  cancelLabel = 'Annuler',
}) => {
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockAdminFinanceAccess(code)) {
      setCodeError("Code d'accès finance incorrect. Accès à l'espace gestion financière refusé.");
      return;
    }
    setCode('');
    setCodeError(null);
    onSuccess();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {codeError && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
          {codeError}
        </div>
      )}

      <div>
        <label htmlFor={inputId} className="block text-xs font-bold text-gray-700 mb-1.5">
          Code d&apos;accès gestion finance
        </label>
        <div className="relative">
          <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id={inputId}
            type={showCode ? 'text' : 'password'}
            autoFocus
            required
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (codeError) setCodeError(null);
            }}
            placeholder="Saisissez le code d'accès finance..."
            className="w-full h-11 pl-10 pr-11 rounded-2xl bg-gray-50 border border-gray-200 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-700 focus:bg-white font-mono"
          />
          <button
            type="button"
            onClick={() => setShowCode((v) => !v)}
            aria-label={showCode ? 'Masquer le code' : 'Afficher le code'}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-700 cursor-pointer"
          >
            {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        {cancelTo ? (
          <Link
            to={cancelTo}
            className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-colors inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{cancelLabel}</span>
          </Link>
        ) : (
          onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-colors cursor-pointer"
            >
              {cancelLabel}
            </button>
          )
        )}
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-cyan-800 hover:bg-cyan-900 text-white text-xs font-black transition-all shadow-md cursor-pointer flex items-center gap-2"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-cyan-200" />
          <span>{submitLabel}</span>
        </button>
      </div>
    </form>
  );
};

interface FinanceAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

/**
 * Modale de saisie du code d'accès à l'espace Gestion Finance depuis la console Administrateur.
 */
export const FinanceAccessModal: React.FC<FinanceAccessModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 border border-gray-150 shadow-2xl space-y-5 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute top-5 right-5 p-2 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3.5 pr-8">
          <div className="w-12 h-12 rounded-2xl bg-cyan-800 text-cyan-200 flex items-center justify-center shrink-0 shadow-md">
            <KeyRound className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-black text-gray-900">
              Accès Gestion Finance
            </h3>
            <p className="text-xs text-gray-500 mt-1 leading-relaxed">
              Cet espace ouvre le contrôle financier Wave Business (vérification des paiements, commissions, reversements vendeurs, litiges, remboursements et rapprochement).
            </p>
          </div>
        </div>

        <FinanceCodeForm
          inputId="finance-access-code-modal"
          submitLabel="Accéder à l'espace Finance"
          onCancel={onClose}
          onSuccess={onSuccess}
        />
      </div>
    </div>
  );
};

interface FinanceAccessGateCardProps {
  onSuccess: () => void;
}

/**
 * Écran de verrouillage affiché sur /finance lorsque l'administrateur n'a pas encore saisi le code d'accès.
 */
export const FinanceAccessGateCard: React.FC<FinanceAccessGateCardProps> = ({ onSuccess }) => (
  <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center p-4">
    <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 border border-gray-200 shadow-xl space-y-5">
      <div className="flex items-start gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-cyan-800 text-cyan-200 flex items-center justify-center shrink-0 shadow-md">
          <Wallet className="w-6 h-6" />
        </div>
        <div>
          <span className="inline-block px-2 py-0.5 rounded-md bg-cyan-100 text-cyan-800 text-[10px] font-black uppercase tracking-wide mb-1">
            Accès protégé
          </span>
          <h2 className="text-lg font-black text-gray-900">
            Espace Gestion Finance verrouillé
          </h2>
          <p className="text-xs text-gray-500 mt-1 leading-relaxed">
            Saisissez le code d&apos;accès finance pour consulter et piloter les opérations Wave Business.
          </p>
        </div>
      </div>

      <FinanceCodeForm
        inputId="finance-access-code-page"
        submitLabel="Déverrouiller l'espace"
        cancelTo="/admin"
        cancelLabel="Retour Admin"
        onSuccess={onSuccess}
      />
    </div>
  </div>
);
