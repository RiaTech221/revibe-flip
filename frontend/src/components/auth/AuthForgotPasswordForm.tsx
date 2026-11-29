import React, { useState, useEffect } from 'react';
import { Phone, Lock, KeyRound, Eye, EyeOff, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { authApi } from '../../services/authService';
import { TurnstileWidget, isTurnstileEnabled } from '../security/TurnstileWidget';

interface AuthForgotPasswordFormProps {
  initialPhone?: string;
  onSuccess: (phone: string) => void;
  onBackToLogin: () => void;
}

const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

export const AuthForgotPasswordForm: React.FC<AuthForgotPasswordFormProps> = ({
  initialPhone = '',
  onSuccess,
  onBackToLogin,
}) => {
  const [step, setStep] = useState<'request' | 'otp' | 'password'>('request');
  const [phone, setPhone] = useState(initialPhone);
  const [otpCode, setOtpCode] = useState('');
  const [skippedOtp, setSkippedOtp] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (error) {
      setTurnstileReset((n) => n + 1);
    }
  }, [error]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = phone.trim();
    if (!cleaned) {
      setError('Veuillez saisir votre numéro de téléphone.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const res = await authApi.forgotPassword(cleaned, turnstileToken || undefined);
      setOtpCode('');
      setSkippedOtp(false);
      setInfoMessage(
        res.data?.message ||
          'Si ce numéro est associé à un compte, un code de réinitialisation a été envoyé par SMS.'
      );
      setStep('otp');
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          "Impossible d'envoyer le code de réinitialisation. Veuillez réessayer."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (otpCode.trim().length < 6) {
      setError('Veuillez saisir le code OTP à 6 chiffres reçu par SMS, ou cliquez sur « Passer ».');
      return;
    }

    setLoading(true);
    try {
      await authApi.verifyResetOtp({
        phone: phone.trim(),
        otpCode: otpCode.trim(),
      });
      setSkippedOtp(false);
      setInfoMessage('Code OTP validé. Définissez votre nouveau mot de passe.');
      setStep('password');
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Code OTP invalide ou expiré. Veuillez réessayer.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSkipOtp = () => {
    setError(null);
    setSkippedOtp(true);
    setInfoMessage('Vérification SMS contournée (mode test). Définissez votre nouveau mot de passe.');
    setStep('password');
  };

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!PASSWORD_REGEX.test(newPassword)) {
      setError(
        'Le mot de passe doit contenir au moins 8 caractères, dont une majuscule, une minuscule et un chiffre.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setLoading(true);
    try {
      if (skippedOtp) {
        await authApi.skipResetOtp({
          phone: phone.trim(),
          newPassword,
        });
      } else {
        await authApi.resetPassword({
          phone: phone.trim(),
          otpCode: otpCode.trim(),
          newPassword,
        });
      }
      onSuccess(phone.trim());
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Impossible de réinitialiser le mot de passe. Veuillez réessayer.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBackToLogin}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-purple-700 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Retour à la connexion</span>
      </button>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-bold flex items-start gap-2 animate-fadeIn">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {infoMessage && step !== 'request' && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-2xl text-xs font-semibold flex items-start gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{infoMessage}</span>
        </div>
      )}

      {step === 'request' && (
        <form onSubmit={handleRequestOtp} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Numéro de téléphone associé au compte
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+221 77 000 00 00"
                className="w-full h-11 pl-10 pr-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white transition-all font-medium"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              Un code de vérification à usage unique valable 10 minutes vous sera envoyé par SMS.
            </p>
          </div>

          <TurnstileWidget onToken={setTurnstileToken} resetSignal={turnstileReset} />

          <button
            type="submit"
            disabled={loading || (isTurnstileEnabled && !turnstileToken)}
            className="w-full h-11 rounded-2xl bg-gradient-to-r from-purple-700 to-pink-600 hover:from-purple-800 hover:to-pink-700 text-white font-black text-xs sm:text-sm shadow-md shadow-purple-600/20 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            {loading ? 'Envoi en cours...' : 'Envoyer le code par SMS'}
          </button>
        </form>
      )}

      {step === 'otp' && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200">
            <span className="font-semibold truncate">{phone}</span>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep('request');
              }}
              className="text-purple-700 hover:text-purple-800 font-bold shrink-0 ml-2 cursor-pointer"
            >
              Modifier
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Code OTP reçu par SMS
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                name="otp_reset_code"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="w-full h-11 pl-10 pr-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white transition-all font-bold tracking-widest"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleSkipOtp}
              disabled={loading}
              className="w-full h-11 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              Passer
            </button>
            <button
              type="submit"
              disabled={loading || otpCode.trim().length < 6}
              className="w-full h-11 rounded-2xl bg-gradient-to-r from-purple-700 to-pink-600 hover:from-purple-800 hover:to-pink-700 text-white font-black text-xs sm:text-sm shadow-md shadow-purple-600/20 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              {loading ? 'Vérification...' : 'Valider le code'}
            </button>
          </div>

          <p className="text-[11px] text-slate-500 text-center">
            En attente d&apos;activation SMS ? Cliquez sur <strong>Passer</strong> pour accéder au changement de mot de passe.
          </p>
        </form>
      )}

      {step === 'password' && (
        <form onSubmit={handleSaveNewPassword} className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200">
            <span className="font-semibold truncate">{phone}</span>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep('otp');
              }}
              className="text-purple-700 hover:text-purple-800 font-bold shrink-0 ml-2 cursor-pointer"
            >
              Retour OTP
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Nouveau mot de passe
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 8 car., 1 maj., 1 min., 1 chiffre"
                className="w-full h-11 pl-10 pr-10 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white transition-all font-medium"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label={showPassword ? 'Masquer' : 'Afficher'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Confirmer le mot de passe
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-11 pl-10 pr-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white transition-all font-medium"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-2xl bg-gradient-to-r from-purple-700 to-pink-600 hover:from-purple-800 hover:to-pink-700 text-white font-black text-xs sm:text-sm shadow-md shadow-purple-600/20 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            {loading ? 'Réinitialisation...' : 'Réinitialiser le mot de passe'}
          </button>
        </form>
      )}
    </div>
  );
};
