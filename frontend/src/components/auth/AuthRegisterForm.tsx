/**
 * Composant d'Authentification : AuthRegisterForm
 *
 * Inscription rapide par numéro de téléphone sénégalais (+221) uniquement.
 */

import React, { useState, useEffect } from 'react';
import { Phone, Loader2, Lock, Eye, EyeOff } from 'lucide-react';
import { TurnstileWidget, isTurnstileEnabled } from '../security/TurnstileWidget';
import { usePlatformStatus } from '../../context/PlatformStatusContext';

interface AuthRegisterFormProps {
  loading: boolean;
  error: string | null;
  disabled?: boolean;
  disabledMessage?: string;
  onSubmit: (
    formData: {
      phone: string;
      countryCode: string;
      password?: string;
    },
    turnstileToken?: string
  ) => void;
  onSwitchToLogin?: () => void;
}

const formatSenegalPhone = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 9);
  const parts = [
    digits.slice(0, 2),
    digits.slice(2, 5),
    digits.slice(5, 7),
    digits.slice(7, 9),
  ].filter(Boolean);
  return parts.join(' ');
};

export const AuthRegisterForm: React.FC<AuthRegisterFormProps> = ({
  loading,
  error,
  disabled = false,
  disabledMessage,
  onSubmit,
  onSwitchToLogin,
}) => {
  const { status: platformStatus } = usePlatformStatus();
  const otpRequired = platformStatus.registrationOtpEnabled !== false;

  const [phoneDisplay, setPhoneDisplay] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  useEffect(() => {
    if (error) {
      setTurnstileReset((n) => n + 1);
    }
  }, [error]);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhoneDisplay(formatSenegalPhone(e.target.value));
    if (localError) setLocalError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    setLocalError(null);

    const digits = phoneDisplay.replace(/\D/g, '');
    if (!/^7\d{8}$/.test(digits)) {
      setLocalError('Veuillez saisir un numéro sénégalais valide au format 7X XXX XX XX.');
      return;
    }

    if (!otpRequired) {
      if (!password || password.length < 8) {
        setLocalError('Le mot de passe doit contenir au moins 8 caractères.');
        return;
      }
      if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
        setLocalError(
          'Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Les deux mots de passe ne correspondent pas.');
        return;
      }
    }

    onSubmit(
      {
        phone: `+221${digits}`,
        countryCode: 'SN',
        ...(otpRequired ? {} : { password }),
      },
      turnstileToken || undefined
    );
  };

  const displayError = error || localError;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {disabled && (
        <div
          role="alert"
          className="p-3.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl text-xs font-bold"
        >
          {disabledMessage ||
            'Les inscriptions sont temporairement indisponibles. Veuillez réessayer plus tard.'}
        </div>
      )}

      {displayError && (
        <div role="alert" className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-bold animate-fadeIn">
          {displayError}
        </div>
      )}

      <div>
        <label htmlFor="auth-register-phone" className="block text-xs font-bold text-slate-700 mb-1.5">
          Numéro de téléphone (Sénégal)
        </label>
        <div className="flex items-stretch rounded-2xl border border-slate-200 bg-slate-50 focus-within:bg-white focus-within:ring-2 focus-within:ring-purple-600 focus-within:border-transparent overflow-hidden transition-all">
          <div className="flex items-center gap-1.5 px-3.5 bg-slate-100 border-r border-slate-200 text-xs sm:text-sm font-black text-slate-700 select-none shrink-0">
            <span>🇸🇳</span>
            <span>+221</span>
          </div>
          <div className="relative flex-1 flex items-center">
            <Phone className="w-4 h-4 text-slate-400 ml-3 shrink-0 pointer-events-none" />
            <input
              id="auth-register-phone"
              type="tel"
              autoComplete="tel-national"
              inputMode="numeric"
              required
              disabled={disabled || loading}
              value={phoneDisplay}
              onChange={handlePhoneChange}
              placeholder="7X XXX XX XX"
              maxLength={12}
              className="w-full h-12 px-3 bg-transparent text-sm sm:text-base text-slate-900 font-bold tracking-wide focus:outline-none font-mono disabled:opacity-60"
            />
          </div>
        </div>
        <p className="text-[11px] text-slate-400 mt-1.5">
          {otpRequired
            ? 'Un code de confirmation OTP à 6 chiffres vous sera envoyé par SMS.'
            : 'Vérification OTP désactivée : votre compte sera activé immédiatement.'}
        </p>
      </div>

      {!otpRequired && (
        <>
          <div>
            <label htmlFor="auth-register-password" className="block text-xs font-bold text-slate-700 mb-1.5">
              Mot de passe
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-register-password"
                type={showPassword ? 'text' : 'password'}
                required
                disabled={disabled || loading}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Min. 8 car. (majuscule, minuscule, chiffre)"
                className="w-full h-12 pl-10 pr-10 rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-600 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="auth-register-confirm-password" className="block text-xs font-bold text-slate-700 mb-1.5">
              Confirmer le mot de passe
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-register-confirm-password"
                type={showPassword ? 'text' : 'password'}
                required
                disabled={disabled || loading}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Retapez votre mot de passe"
                className="w-full h-12 pl-10 pr-4 rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-600 disabled:opacity-60"
              />
            </div>
          </div>
        </>
      )}

      <TurnstileWidget onToken={setTurnstileToken} resetSignal={turnstileReset} />

      <button
        type="submit"
        aria-busy={loading}
        disabled={disabled || loading || (isTurnstileEnabled && !turnstileToken)}
        className="w-full h-12 rounded-2xl bg-gradient-to-r from-purple-700 to-pink-600 hover:from-purple-800 hover:to-pink-700 text-white font-black text-xs sm:text-sm shadow-md shadow-purple-600/20 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        {loading && <Loader2 className="w-4 h-4 motion-safe:animate-spin shrink-0" />}
        <span>
          {loading
            ? otpRequired
              ? 'Envoi du code OTP...'
              : 'Création du compte...'
            : isTurnstileEnabled && !turnstileToken
            ? 'Vérification de sécurité...'
            : otpRequired
            ? 'Continuer'
            : 'Créer mon compte'}
        </span>
      </button>

      {onSwitchToLogin && (
        <p className="text-center text-xs text-slate-500 pt-2">
          Déjà inscrit ?{' '}
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="text-purple-700 font-bold hover:underline cursor-pointer"
          >
            Se connecter
          </button>
        </p>
      )}
    </form>
  );
};
