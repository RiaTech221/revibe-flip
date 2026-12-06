/**
 * Composant d'Authentification : AuthModal
 * 
 * Gère une sous-partie du processus d'inscription, connexion ou vérification OTP (AuthModal).
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { usePlatformStatus } from '../../context/PlatformStatusContext';
import { extractPlatformErrorMessage, featureBlocked } from '../../utils/platformStatus';
import { authApi } from '../../services/authService';
import { X } from 'lucide-react';
import { Logo } from '../Logo';
import { AuthLoginForm } from './AuthLoginForm';
import { AuthRegisterForm } from './AuthRegisterForm';
import { AuthOtpForm } from './AuthOtpForm';
import { AuthForgotPasswordForm } from './AuthForgotPasswordForm';

/**
 * Modale d'authentification universelle (Connexion, Inscription, OTP, Mot de passe oublié).
 * Orchestrée en sous-composants spécialisés avec fermeture fluide.
 */
export const AuthModal: React.FC = () => {
  const { isAuthModalOpen, authModalMode, pendingPhone, closeAuthModal, login, openAuthModal } =
    useAuth();
  const { status: platformStatus } = usePlatformStatus();
  const registrationDisabled = featureBlocked(platformStatus, 'REGISTRATION');

  const [mode, setMode] = useState<'login' | 'register' | 'otp' | 'forgot-password'>(authModalMode);
  const [phoneForOtp, setPhoneForOtp] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMode(authModalMode);
    if (pendingPhone) {
      setPhoneForOtp(pendingPhone);
    }
  }, [authModalMode, pendingPhone]);

  if (!isAuthModalOpen) return null;

  const handleLoginSubmit = async (identifier: string, password: string, turnstileToken?: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await authApi.login({ identifier, password }, turnstileToken);
      const data = res.data.data;
      if (data.token) {
        login(data.token, data.user);
        closeAuthModal();
      } else {
        setPhoneForOtp(identifier);
        setMode('otp');
      }
    } catch (err: any) {
      if (!err.response || err.code === 'ERR_NETWORK') {
        setError('Impossible de joindre le serveur backend (http://localhost:8080). Assurez-vous que le backend Spring Boot est bien démarré.');
      } else {
        setError(err.response?.data?.message || 'Identifiants incorrects.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (formData: any, turnstileToken?: string) => {
    setError(null);
    setLoading(true);
    try {
      await authApi.register(formData, turnstileToken);
      setPhoneForOtp(formData.phone);
      setMode('otp');
    } catch (err: any) {
      setError(
        extractPlatformErrorMessage(err) || "Erreur lors de l'inscription."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (otpCode: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await authApi.verifyOtp({ phone: phoneForOtp, otpCode });
      const data = res.data.data;
      login(data.token, data.user);
      closeAuthModal();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Code OTP invalide.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 border border-slate-150 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        {/* Fermer */}
        <button
          onClick={closeAuthModal}
          className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label="Fermer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* En-tête */}
        <div className="flex flex-col items-center text-center mb-6">
          <Logo size="md" />
          <h2 className="text-xl font-black text-slate-900 mt-3">
            {mode === 'login' && 'Connexion'}
            {mode === 'register' && 'Créer un compte'}
            {mode === 'otp' && 'Vérification de sécurité'}
            {mode === 'forgot-password' && 'Mot de passe oublié'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {mode === 'login' && 'Accédez à vos commandes et discussions'}
            {mode === 'register' && 'Rejoignez la communauté de seconde main'}
            {mode === 'otp' && 'Confirmez votre identité par SMS'}
            {mode === 'forgot-password' && 'Réinitialisez votre mot de passe par OTP SMS'}
          </p>
        </div>

        {successMessage && mode === 'login' && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-2xl text-xs font-bold">
            {successMessage}
          </div>
        )}

        {/* Contenu selon le mode */}
        {mode === 'login' && (
          <AuthLoginForm
            initialIdentifier={phoneForOtp}
            loading={loading}
            error={error}
            onSubmit={handleLoginSubmit}
            onSwitchToRegister={() => {
              setError(null);
              setSuccessMessage(null);
              setMode('register');
            }}
            onForgotPassword={(currentIdentifier) => {
              setError(null);
              setSuccessMessage(null);
              if (currentIdentifier) {
                setPhoneForOtp(currentIdentifier);
              }
              setMode('forgot-password');
            }}
          />
        )}

        {mode === 'forgot-password' && (
          <AuthForgotPasswordForm
            initialPhone={phoneForOtp}
            onSuccess={(phone) => {
              setPhoneForOtp(phone);
              setError(null);
              setSuccessMessage('Mot de passe réinitialisé avec succès. Connectez-vous.');
              setMode('login');
            }}
            onBackToLogin={() => {
              setError(null);
              setMode('login');
            }}
          />
        )}

        {mode === 'register' && (
          <AuthRegisterForm
            loading={loading}
            error={error}
            disabled={registrationDisabled}
            disabledMessage="Les inscriptions sont temporairement indisponibles. Veuillez réessayer plus tard."
            onSubmit={handleRegisterSubmit}
            onSwitchToLogin={() => {
              setError(null);
              setMode('login');
            }}
          />
        )}

        {mode === 'otp' && (
          <AuthOtpForm
            phone={phoneForOtp}
            loading={loading}
            error={error}
            onSubmit={handleOtpSubmit}
            onBack={() => {
              setError(null);
              setMode('login');
            }}
          />
        )}
      </div>
    </div>
  );
};
