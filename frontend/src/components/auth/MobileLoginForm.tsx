/**
 * Formulaire de connexion version mobile ReVibe FliP
 *
 * Réplique fidèle du LoginScreen React Native :
 *  * - Bascule Téléphone / Email avec formatage sénégalais (+221)
 *  * - Badge préfixe 🇸🇳 +221, icônes Phone/Lock, œil pour le mot de passe
 *  * - Turnstile anti-bot, bouton primaire plein largeur
 */

import React, { useState, useEffect } from 'react';
import { Phone, Lock, Eye, EyeOff, Loader2 } from 'lucide-react';
import { TurnstileWidget, isTurnstileEnabled } from '../security/TurnstileWidget';

interface MobileLoginFormProps {
  initialIdentifier?: string;
  loading: boolean;
  error: string | null;
  onSubmit: (identifier: string, password: string, turnstileToken?: string) => void;
  onSwitchToRegister?: () => void;
  onForgotPassword?: (currentIdentifier: string) => void;
}

/** Même formatage que le LoginScreen natif : "77 000 00 00" */
const formatLoginIdentifier = (raw: string): string => {
  if (raw.includes('@')) return raw;
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00221')) digits = digits.slice(5);
  else if (digits.startsWith('221') && digits.length >= 11) digits = digits.slice(3);
  digits = digits.slice(0, 9);
  return [
    digits.slice(0, 2),
    digits.slice(2, 5),
    digits.slice(5, 7),
    digits.slice(7, 9),
  ]
    .filter(Boolean)
    .join(' ');
};

/** Normalisation avant envoi : +221XXXXXXXXX (identique au natif) */
const normalizeLoginIdentifier = (raw: string): string => {
  const trimmed = raw.trim();
  if (trimmed.includes('@')) return trimmed;
  let digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('00221')) digits = digits.slice(5);
  if (digits.startsWith('221') && digits.length === 11) return `+${digits}`;
  if (digits.length === 9) return `+221${digits}`;
  return trimmed;
};

export const MobileLoginForm: React.FC<MobileLoginFormProps> = ({
  initialIdentifier = '',
  loading,
  error,
  onSubmit,
  onSwitchToRegister,
  onForgotPassword,
}) => {
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [loginMode, setLoginMode] = useState<'phone' | 'email'>('phone');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const isEmailMode = loginMode === 'email';

  useEffect(() => {
    if (initialIdentifier) {
      setIdentifier(initialIdentifier);
    }
  }, [initialIdentifier]);

  useEffect(() => {
    if (error) {
      setTurnstileReset((n) => n + 1);
    }
  }, [error]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = isEmailMode ? identifier.trim() : normalizeLoginIdentifier(identifier);
    onSubmit(normalized, password, turnstileToken || undefined);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-0">
      {/* Identifiant : Téléphone / Email */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <label className="text-sm font-semibold text-slate-900">
            {isEmailMode ? 'Email' : 'Numéro de téléphone'}
          </label>
          <button
            type="button"
            onClick={() => setLoginMode(isEmailMode ? 'phone' : 'email')}
            className="text-[13px] font-bold text-purple-700"
          >
            {isEmailMode ? 'Utiliser le téléphone' : 'Utiliser l’email'}
          </button>
        </div>
        <div className="flex items-center bg-white border border-slate-200 rounded-xl px-3 overflow-hidden">
          {!isEmailMode && (
            <span className="bg-slate-100 border-r border-slate-200 px-3 py-3.5 -ml-3 mr-1 text-sm font-extrabold text-slate-900 whitespace-nowrap">
              🇸🇳 +221
            </span>
          )}
          <Phone className="w-[18px] h-[18px] text-slate-500 mr-2.5 shrink-0" />
          <input
            type="text"
            inputMode={isEmailMode ? 'email' : 'tel'}
            autoComplete="username"
            required
            disabled={loading}
            value={identifier}
            onChange={(e) =>
              setIdentifier(isEmailMode ? e.target.value : formatLoginIdentifier(e.target.value))
            }
            placeholder={isEmailMode ? 'user@exemple.sn' : '77 000 00 00'}
            className="flex-1 py-3.5 text-[15px] text-slate-900 placeholder-slate-500 bg-transparent focus:outline-none disabled:opacity-60 min-w-0"
          />
        </div>
      </div>

      {/* Mot de passe */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <label className="text-sm font-semibold text-slate-900">Mot de passe</label>
          {onForgotPassword && (
            <button
              type="button"
              onClick={() => onForgotPassword(identifier.trim())}
              className="text-[13px] font-bold text-purple-700"
            >
              Mot de passe oublié ?
            </button>
          )}
        </div>
        <div className="flex items-center bg-white border border-slate-200 rounded-xl px-3">
          <Lock className="w-[18px] h-[18px] text-slate-500 mr-2.5 shrink-0" />
          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            disabled={loading}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="flex-1 py-3.5 text-[15px] text-slate-900 placeholder-slate-500 bg-transparent focus:outline-none disabled:opacity-60 min-w-0"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            className="p-1 text-slate-500"
          >
            {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-[10px] px-3 py-2.5 mb-3">
          <p className="text-[13px] font-semibold text-red-600">{error}</p>
        </div>
      )}

      <TurnstileWidget onToken={setTurnstileToken} resetSignal={turnstileReset} />

      <button
        type="submit"
        disabled={loading || (isTurnstileEnabled && !turnstileToken)}
        className="w-full bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white rounded-xl py-4 mt-3 text-base font-bold flex items-center justify-center gap-2 transition-colors"
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        {loading
          ? 'Connexion en cours...'
          : isTurnstileEnabled && !turnstileToken
          ? 'Vérification de sécurité...'
          : 'Se connecter'}
      </button>

      <div className="flex justify-center items-center gap-1.5 mt-6">
        <span className="text-sm text-slate-600">Pas encore de compte ?</span>
        {onSwitchToRegister && (
          <button
            type="button"
            onClick={onSwitchToRegister}
            className="text-sm font-bold text-purple-700"
          >
            Créer un compte
          </button>
        )}
      </div>
    </form>
  );
};
