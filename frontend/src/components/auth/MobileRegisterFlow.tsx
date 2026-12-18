/**
 * Étapes d'inscription version mobile ReVibe FliP
 *
 * Réplique fidèle du RegisterScreen React Native (3 étapes) :
 *  * Étape 1 : numéro de téléphone sénégalais (+221, format 7X XXX XX XX)
 *  * Étape 2 : validation OTP SMS (code 6 chiffres, passer, renvoyer)
 *  * Étape 3 : création du mot de passe (œil, confirmation)
 */

import React, { useState, useEffect } from 'react';
import {
  Phone,
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { TurnstileWidget, isTurnstileEnabled } from '../security/TurnstileWidget';
import { authApi } from '../../services/authService';
import { usePlatformStatus } from '../../context/PlatformStatusContext';

/* ============================ Utilitaires (identiques au natif) ============================ */

const formatSenegalPhone = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 9);
  return [
    digits.slice(0, 2),
    digits.slice(2, 5),
    digits.slice(5, 7),
    digits.slice(7, 9),
  ]
    .filter(Boolean)
    .join(' ');
};

const validateNewPassword = (password: string, confirmPassword: string): string | null => {
  if (!password || password.length < 8) {
    return 'Le mot de passe doit contenir au moins 8 caractères.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    return 'Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre.';
  }
  if (password !== confirmPassword) {
    return 'Les deux mots de passe ne correspondent pas.';
  }
  return null;
};

/* ============================ Styles partagés (tokens natifs) ============================ */

const inputWrap =
  'flex items-center bg-white border border-slate-200 rounded-xl px-3 overflow-hidden';
const inputBase =
  'flex-1 py-3.5 pr-3 text-[15px] text-slate-900 placeholder-slate-500 bg-transparent focus:outline-none min-w-0 disabled:opacity-60';
const primaryButton =
  'w-full bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white rounded-xl py-4 mt-3 text-[15px] font-bold flex items-center justify-center gap-2 transition-colors';
const labelClass = 'block text-sm font-semibold text-slate-900 mb-2';

/* ============================ Étape 1 : Téléphone ============================ */

interface MobileRegisterPhoneStepProps {
  loading: boolean;
  error?: string | null;
  disabled: boolean;
  disabledMessage?: string;
  onSubmit: (
    formData: { phone: string; countryCode: string; password?: string },
    turnstileToken?: string
  ) => void;
  onSwitchToLogin?: () => void;
}

export const MobileRegisterPhoneStep: React.FC<MobileRegisterPhoneStepProps> = ({
  loading,
  error,
  disabled,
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
    if (localError) setTurnstileReset((n) => n + 1);
  }, [localError]);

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
      const validationError = validateNewPassword(password, confirmPassword);
      if (validationError) {
        setLocalError(validationError);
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

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-6">
        <h2 className="text-[26px] font-extrabold text-slate-900 mb-2">Rejoignez la communauté</h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          {otpRequired
            ? 'Entrez votre numéro sénégalais pour recevoir votre code de vérification par SMS.'
            : 'Entrez votre numéro sénégalais et créez votre mot de passe pour accéder directement à ReVibe FliP.'}
        </p>
      </div>

      {disabled && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-[10px] px-3 py-2.5 mb-3.5 text-[13px] font-semibold">
          {disabledMessage ||
            'Les inscriptions sont temporairement indisponibles. Veuillez réessayer plus tard.'}
        </div>
      )}
      {(error || localError) && (
        <div className="bg-red-50 border border-red-200 rounded-[10px] px-3 py-2.5 mb-3.5">
          <p className="text-[13px] font-semibold text-red-600">{error || localError}</p>
        </div>
      )}

      <div className="mb-4">
        <label className={labelClass}>Numéro de téléphone *</label>
        <div className={inputWrap}>
          <span className="bg-slate-100 border-r border-slate-200 px-3 py-3.5 -ml-3 mr-1 text-sm font-extrabold text-slate-900 whitespace-nowrap">
            🇸🇳 +221
          </span>
          <Phone className="w-[18px] h-[18px] text-slate-500 mx-2 shrink-0" />
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            required
            disabled={disabled || loading}
            value={phoneDisplay}
            onChange={(e) => {
              setPhoneDisplay(formatSenegalPhone(e.target.value));
              if (localError) setLocalError(null);
            }}
            placeholder="7X XXX XX XX"
            maxLength={12}
            className={inputBase}
          />
        </div>
      </div>

      {!otpRequired && (
        <>
          <div className="mb-4">
            <label className={labelClass}>Mot de passe *</label>
            <div className={inputWrap}>
              <Lock className="w-[18px] h-[18px] text-slate-500 mr-2.5 shrink-0" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                disabled={disabled || loading}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Min. 8 car. (A-Z, a-z, 0-9)"
                className={inputBase}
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

          <div className="mb-4">
            <label className={labelClass}>Confirmer le mot de passe *</label>
            <div className={inputWrap}>
              <Lock className="w-[18px] h-[18px] text-slate-500 mr-2.5 shrink-0" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                disabled={disabled || loading}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="••••••••"
                className={inputBase}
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
        </>
      )}

      <TurnstileWidget onToken={setTurnstileToken} resetSignal={turnstileReset} />

      <button
        type="submit"
        disabled={
          disabled || loading || (isTurnstileEnabled && !turnstileToken)
        }
        className={primaryButton}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <span>{otpRequired ? 'Continuer' : 'Créer mon compte'}</span>
        )}
      </button>

      {onSwitchToLogin && (
        <div className="flex justify-center items-center gap-1.5 mt-6">
          <span className="text-sm text-slate-600">Déjà inscrit ?</span>
          <button type="button" onClick={onSwitchToLogin} className="text-sm font-bold text-purple-700">
            Se connecter
          </button>
        </div>
      )}
    </form>
  );
};

/* ============================ Étape 2 : OTP ============================ */

interface MobileRegisterOtpStepProps {
  phone: string;
  loading: boolean;
  error: string | null;
  onSubmit: (otpCode: string) => void;
  onBack?: () => void;
  onSkip?: () => void;
}

export const MobileRegisterOtpStep: React.FC<MobileRegisterOtpStepProps> = ({
  phone,
  loading,
  error,
  onSubmit,
  onBack,
  onSkip,
}) => {
  const [otpCode, setOtpCode] = useState('');
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(otpCode.trim());
  };

  const handleResend = async () => {
    setResending(true);
    setResendMessage(null);
    try {
      await authApi.resendOtp(phone, turnstileToken || undefined);
      setResendMessage('Nouveau code envoyé par SMS.');
    } catch {
      setResendMessage('Erreur lors du renvoi du code.');
    } finally {
      setResending(false);
      setTurnstileReset((n) => n + 1);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-6">
        <div className="w-[52px] h-[52px] rounded-2xl bg-purple-100 flex items-center justify-center mb-3.5">
          <ShieldCheck className="w-7 h-7 text-purple-700" />
        </div>
        <h2 className="text-[26px] font-extrabold text-slate-900 mb-2">Validation SMS</h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Saisissez le code à 6 chiffres envoyé au <span className="font-semibold text-slate-800">{phone}</span>.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-[10px] px-3 py-2.5 mb-3.5">
          <p className="text-[13px] font-semibold text-red-600">{error}</p>
        </div>
      )}
      {resendMessage && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-[10px] px-3 py-2.5 mb-3.5">
          <p className="text-[13px] font-semibold text-emerald-700">{resendMessage}</p>
        </div>
      )}

      <div className="mb-4">
        <label className={labelClass}>Code OTP</label>
        <div className={inputWrap}>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            maxLength={6}
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            className={`${inputBase} text-center text-[22px] font-extrabold tracking-[0.5em]`}
          />
        </div>
      </div>

      <div className="flex gap-3 mt-3">
        {onSkip && (
          <button
            type="button"
            onClick={onSkip}
            disabled={loading}
            className="flex-1 border border-slate-200 bg-white rounded-xl py-4 text-[15px] font-bold text-slate-900 disabled:opacity-60"
          >
            Passer
          </button>
        )}
        <button
          type="submit"
          disabled={loading || otpCode.length < 4}
          className={`${onSkip ? 'flex-1' : 'w-full'} bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white rounded-xl py-4 text-[15px] font-bold flex items-center justify-center gap-2 transition-colors`}
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Valider le code</span>}
        </button>
      </div>

      <TurnstileWidget onToken={setTurnstileToken} resetSignal={turnstileReset} />

      <div className="flex items-center justify-between mt-[18px] pt-1 text-xs">
        {onBack && (
          <button type="button" onClick={onBack} className="text-slate-500 hover:text-slate-800 font-bold">
            Modifier le numéro
          </button>
        )}
        <button
          type="button"
          onClick={handleResend}
          disabled={resending || (isTurnstileEnabled && !turnstileToken)}
          className="text-purple-700 hover:text-purple-800 font-bold flex items-center gap-1 disabled:opacity-50 ml-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
          <span>Renvoyer le code</span>
        </button>
      </div>
    </form>
  );
};

/* ============================ Étape 3 : Mot de passe ============================ */

interface MobileRegisterPasswordStepProps {
  phone: string;
  loading: boolean;
  error: string | null;
  onSubmit: (password: string) => void;
}

export const MobileRegisterPasswordStep: React.FC<MobileRegisterPasswordStepProps> = ({
  phone,
  loading,
  error,
  onSubmit,
}) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const validationError = validateNewPassword(password, confirmPassword);
    if (validationError) {
      setLocalError(validationError);
      return;
    }
    onSubmit(password);
  };

  const displayError = localError || error;

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-6">
        <div className="inline-flex items-center gap-1.5 bg-emerald-50 rounded-full px-3 py-1.5 mb-3">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          <span className="text-xs font-bold text-emerald-700">Numéro vérifié !</span>
        </div>
        <h2 className="text-[26px] font-extrabold text-slate-900 mb-2">Créer votre mot de passe</h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Définissez un mot de passe pour vous reconnecter facilement avec votre numéro ({phone}).
        </p>
      </div>

      {displayError && (
        <div className="bg-red-50 border border-red-200 rounded-[10px] px-3 py-2.5 mb-3.5">
          <p className="text-[13px] font-semibold text-red-600">{displayError}</p>
        </div>
      )}

      <div className="mb-4">
        <label className={labelClass}>Nouveau mot de passe *</label>
        <div className={inputWrap}>
          <Lock className="w-[18px] h-[18px] text-slate-500 mr-2.5 shrink-0" />
          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min. 8 car. (A-Z, a-z, 0-9)"
            className={inputBase}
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

      <div className="mb-4">
        <label className={labelClass}>Confirmer le mot de passe *</label>
        <div className={inputWrap}>
          <Lock className="w-[18px] h-[18px] text-slate-500 mr-2.5 shrink-0" />
          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
            className={inputBase}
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

      <button type="submit" disabled={loading} className={primaryButton}>
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <span>Enregistrer et accéder à la marketplace</span>
        )}
      </button>
    </form>
  );
};
