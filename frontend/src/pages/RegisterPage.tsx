/**
 * Page d'Inscription Utilisateur ReVibe FliP
 * 
 * Formulaire d'ouverture de compte sur la marketplace :
 *  * - Sélection du pays d'Afrique de l'Ouest/Centrale avec indicatif téléphonique
 *  * - Saisie des informations de base et mot de passe sécurisé
 *  * - Étape de vérification par code OTP (SMS)
 */

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import { extractPlatformErrorMessage, featureBlocked } from '../utils/platformStatus';
import { authApi } from '../services/authService';
import { ArrowLeft } from 'lucide-react';
import {
  AuthSplitHero,
  AuthRegisterForm,
  AuthOtpForm,
  AuthSetPasswordForm,
  MobileRegisterPhoneStep,
  MobileRegisterOtpStep,
  MobileRegisterPasswordStep,
} from '../components/auth';

/**
 * Page d'inscription et de vérification OTP ReVibe FliP.
 * Architecture modulaire encapsulée dans `components/auth/`.
 */
export const RegisterPage: React.FC = () => {
  const { login } = useAuth();
  const { status: platformStatus } = usePlatformStatus();
  const registrationDisabled = featureBlocked(platformStatus, 'REGISTRATION');
  const otpRequired = platformStatus.registrationOtpEnabled !== false;
  const navigate = useNavigate();

  const [step, setStep] = useState<'REGISTER' | 'OTP' | 'PASSWORD'>('REGISTER');
  const [phoneForOtp, setPhoneForOtp] = useState('');
  const [registrationToken, setRegistrationToken] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegisterSubmit = async (formData: any, turnstileToken?: string) => {
    setError(null);
    setLoading(true);

    try {
      const res = await authApi.register(formData, turnstileToken);
      const data = res.data?.data;
      setPhoneForOtp(formData.phone);
      if (data?.user && data?.token) {
        login(data.token, data.user);
        navigate('/', { replace: true });
        return;
      }
      setStep('OTP');
    } catch (err: any) {
      setError(
        extractPlatformErrorMessage(err) ||
          err.response?.data?.message ||
          "Erreur lors de l'inscription."
      );
    } finally {
      setLoading(false);
    }
  };

  // Après OTP : soit un compte existant est connecté directement (chemin
  // legacy), soit on reçoit un jeton de finalisation — le compte n'est créé
  // qu'à l'envoi du mot de passe via /auth/complete-registration.
  const handleVerifiedOtpResponse = (data: any) => {
    if (data?.user) {
      login(data.token, data.user);
      navigate('/');
      return;
    }
    if (data?.token) {
      setRegistrationToken(data.token);
      setStep('PASSWORD');
    }
  };

  const handleVerifyOtpSubmit = async (otpCode: string) => {
    setError(null);
    setLoading(true);

    try {
      const res = await authApi.verifyOtp({ phone: phoneForOtp, otpCode });
      handleVerifiedOtpResponse(res.data.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Code OTP invalide.');
    } finally {
      setLoading(false);
    }
  };

  const handleSkipOtp = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await authApi.skipOtp(phoneForOtp);
      handleVerifiedOtpResponse(res.data.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Impossible de passer la vérification OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleSetPasswordSubmit = async (password: string) => {
    setError(null);
    if (!registrationToken) {
      setError('Session d’inscription expirée. Veuillez recommencer.');
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.completeRegistration({ registrationToken, password });
      const data = res.data.data;
      login(data.token, data.user);
      navigate('/');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de l’enregistrement du mot de passe.');
    } finally {
      setLoading(false);
    }
  };

  // Retour contextuel identique au natif : OTP -> téléphone, mot de passe -> OTP, sinon accueil
  const handleMobileBack = () => {
    if (step === 'OTP') setStep('REGISTER');
    else if (step === 'PASSWORD') setStep('OTP');
    else navigate('/');
  };

  const mobileStepIndex = step === 'REGISTER' ? 1 : step === 'OTP' ? 2 : 3;
  const mobileHeaderTitle =
    step === 'REGISTER'
      ? 'Créer un compte'
      : step === 'OTP'
      ? 'Vérification OTP'
      : 'Créer un mot de passe';

  return (
    <>
      {/* ============ MOBILE : réplique du RegisterScreen natif ============ */}
      <div className="sm:hidden min-h-screen bg-slate-50 flex flex-col">
        <div className="flex items-center gap-3 px-4 pt-4">
          <button
            type="button"
            onClick={handleMobileBack}
            className="inline-flex items-center justify-center w-8 h-8 text-slate-900"
            aria-label="Retour"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-lg font-extrabold text-slate-900">{mobileHeaderTitle}</span>
        </div>

        <div className="flex-1 px-6 pb-10 pt-2">
          {/* Indicateur d'étapes (masqué si l'OTP d'inscription est désactivé) */}
          {otpRequired && (
            <div className="flex items-center gap-1.5 mb-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className={`h-1.5 rounded ${n === mobileStepIndex ? 'w-7 bg-purple-700' : 'w-[18px] bg-slate-200'}`}
                />
              ))}
              <span className="text-xs font-bold text-slate-600 ml-1.5">
                Étape {mobileStepIndex} / 3
              </span>
            </div>
          )}

          {step === 'REGISTER' && (
            <MobileRegisterPhoneStep
              loading={loading}
              error={error}
              disabled={registrationDisabled}
              disabledMessage="Les inscriptions sont temporairement indisponibles. Veuillez réessayer plus tard."
              onSubmit={handleRegisterSubmit}
              onSwitchToLogin={() => navigate('/login')}
            />
          )}
          {step === 'OTP' && (
            <MobileRegisterOtpStep
              phone={phoneForOtp}
              loading={loading}
              error={error}
              onSubmit={handleVerifyOtpSubmit}
              onBack={() => setStep('REGISTER')}
              onSkip={handleSkipOtp}
            />
          )}
          {step === 'PASSWORD' && (
            <MobileRegisterPasswordStep
              phone={phoneForOtp}
              loading={loading}
              error={error}
              onSubmit={handleSetPasswordSubmit}
            />
          )}

          <div className="text-center text-[11px] text-slate-400 mt-8">
            En créant un compte, vous acceptez nos Conditions Générales et notre Politique de Confidentialité.
          </div>
        </div>
      </div>

      {/* ============ DESKTOP : layout split hero + formulaire ============ */}
      <div className="hidden sm:flex min-h-screen bg-white flex-col md:flex-row relative">
      {/* 1. PANNEAU LATÉRAL GAUCHE */}
      <AuthSplitHero
        heading={
          <>
            Rejoignez <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-pink-400 via-orange-400 to-amber-300">
              REVIBE FLIP
            </span>
          </>
        }
        subtitle="Créez votre compte en quelques secondes et commencez à vendre ou acheter des articles de qualité."
      />

      {/* 2. FORMULAIRE D'INSCRIPTION / OTP DROITE */}
      <div className="w-full md:w-7/12 flex flex-col justify-between p-6 sm:p-12 lg:p-20 relative">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-purple-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Retour à l'accueil</span>
          </Link>
        </div>

        <div className="max-w-md w-full mx-auto my-8">
          {step === 'REGISTER' && (
            <>
              <div className="mb-6">
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  Créer un compte
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Rejoignez la plus grande marketplace circulaire en Afrique de l'Ouest.
                </p>
              </div>

              <AuthRegisterForm
                loading={loading}
                error={error}
                disabled={registrationDisabled}
                disabledMessage="Les inscriptions sont temporairement indisponibles. Veuillez réessayer plus tard."
                onSubmit={handleRegisterSubmit}
                onSwitchToLogin={() => navigate('/login')}
              />
            </>
          )}
          {step === 'OTP' && (
            <AuthOtpForm
              phone={phoneForOtp}
              loading={loading}
              error={error}
              onSubmit={handleVerifyOtpSubmit}
              onBack={() => setStep('REGISTER')}
              onSkip={handleSkipOtp}
            />
          )}
          {step === 'PASSWORD' && (
            <AuthSetPasswordForm
              loading={loading}
              error={error}
              onSubmit={handleSetPasswordSubmit}
              onSkip={() => navigate('/')}
            />
          )}
        </div>

        <div className="text-center text-[11px] text-slate-400">
          En créant un compte, vous acceptez nos Conditions Générales et notre Politique de Confidentialité.
        </div>
      </div>
      </div>
    </>
  );
};
