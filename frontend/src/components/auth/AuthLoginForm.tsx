/**
 * Composant d'Authentification : AuthLoginForm
 * 
 * Gère une sous-partie du processus d'inscription, connexion ou vérification OTP (AuthLoginForm).
 */

import React, { useState, useEffect } from 'react';
import { Lock, Phone, Loader2, Eye, EyeOff } from 'lucide-react';
import { TurnstileWidget, isTurnstileEnabled } from '../security/TurnstileWidget';

interface AuthLoginFormProps {
  initialIdentifier?: string;
  loading: boolean;
  error: string | null;
  onSubmit: (identifier: string, password: string, turnstileToken?: string) => void;
  onSwitchToRegister?: () => void;
  onForgotPassword?: (currentIdentifier: string) => void;
}

/**
 * Formulaire de connexion épuré (Numéro de téléphone / Email + Mot de passe).
 */
export const AuthLoginForm: React.FC<AuthLoginFormProps> = ({
  initialIdentifier = '',
  loading,
  error,
  onSubmit,
  onSwitchToRegister,
  onForgotPassword,
}) => {
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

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
    onSubmit(identifier.trim(), password, turnstileToken || undefined);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div role="alert" className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-bold animate-fadeIn">
          {error}
        </div>
      )}

      <div>
        <label htmlFor="auth-login-identifier" className="block text-xs font-bold text-slate-700 mb-1.5">
          Numéro de téléphone ou Email
        </label>
        <div className="relative">
          <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="auth-login-identifier"
            type="text"
            autoComplete="username"
            required
            disabled={loading}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="+221 77 000 00 00 ou email"
            className="w-full h-11 pl-10 pr-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white transition-all font-medium disabled:opacity-60"
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor="auth-login-password" className="text-xs font-bold text-slate-700">Mot de passe</label>
          {onForgotPassword && (
            <button
              type="button"
              onClick={() => onForgotPassword(identifier.trim())}
              className="text-[11px] font-bold text-purple-700 hover:text-purple-800 cursor-pointer"
            >
              Mot de passe oublié ?
            </button>
          )}
        </div>
        <div className="relative">
          <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="auth-login-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            disabled={loading}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full h-11 pl-10 pr-10 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white transition-all font-medium disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <TurnstileWidget onToken={setTurnstileToken} resetSignal={turnstileReset} />

      <button
        type="submit"
        aria-busy={loading}
        disabled={loading || (isTurnstileEnabled && !turnstileToken)}
        className="w-full h-11 rounded-2xl bg-gradient-to-r from-purple-700 to-pink-600 hover:from-purple-800 hover:to-pink-700 text-white font-black text-xs sm:text-sm shadow-md shadow-purple-600/20 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        {loading && <Loader2 className="w-4 h-4 motion-safe:animate-spin shrink-0" />}
        <span>
          {loading
            ? 'Connexion en cours...'
            : isTurnstileEnabled && !turnstileToken
            ? 'Vérification de sécurité...'
            : 'Se connecter'}
        </span>
      </button>

      {onSwitchToRegister && (
        <div className="text-center pt-2">
          <p className="text-xs text-slate-500">
            Pas encore de compte ?{' '}
            <button
              type="button"
              onClick={onSwitchToRegister}
              className="font-bold text-purple-700 hover:text-purple-800 cursor-pointer"
            >
              Créer un compte
            </button>
          </p>
        </div>
      )}
    </form>
  );
};
