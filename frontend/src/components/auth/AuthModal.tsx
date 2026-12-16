/**
 * Composant d'Authentification : AuthModal
 * 
 * Gère une sous-partie du processus d'inscription, connexion ou vérification OTP (AuthModal).
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { usePlatformStatus } from '../../context/PlatformStatusContext';
import { extractPlatformErrorMessage, featureBlocked } from '../../utils/platformStatus';
import { authApi } from '../../services/authService';
import { Logo } from '../Logo';
import { Modal } from '../common/Modal';
import { AuthLoginForm } from './AuthLoginForm';
import { AuthRegisterForm } from './AuthRegisterForm';
import { AuthOtpForm } from './AuthOtpForm';
import { AuthSetPasswordForm } from './AuthSetPasswordForm';
import { AuthForgotPasswordForm } from './AuthForgotPasswordForm';

/**
 * Modale d'authentification universelle (Connexion, Inscription, OTP, Mot de passe oublié).
 * Orchestrée en sous-composants spécialisés avec fermeture fluide.
 */
export const AuthModal: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthModalOpen, authModalMode, pendingPhone, closeAuthModal, login, openAuthModal } =
    useAuth();
  const { status: platformStatus } = usePlatformStatus();
  const registrationDisabled = featureBlocked(platformStatus, 'REGISTRATION');

  const [mode, setMode] = useState<'login' | 'register' | 'otp' | 'password' | 'forgot-password'>(authModalMode);
  const [phoneForOtp, setPhoneForOtp] = useState('');
  const [registrationToken, setRegistrationToken] = useState<string | null>(null);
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
        if (data.user?.role === 'ROLE_ADMIN' || data.user?.role === 'ROLE_COLLABORATOR') {
          navigate('/admin', { replace: true });
        }
      } else {
        setPhoneForOtp(identifier);
        setMode('otp');
      }
    } catch (err: any) {
      if (!err.response || err.code === 'ERR_NETWORK') {
        setError('Impossible de joindre le serveur. Vérifiez votre connexion internet et réessayez.');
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
      const res = await authApi.register(formData, turnstileToken);
      const data = res.data?.data;
      if (data?.user && data?.token) {
        login(data.token, data.user);
        closeAuthModal();
        if (data.user?.role === 'ROLE_ADMIN' || data.user?.role === 'ROLE_COLLABORATOR') {
          navigate('/admin', { replace: true });
        }
        return;
      }
      setPhoneForOtp(formData.phone);
      setMode('otp');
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

  const handleOtpSubmit = async (otpCode: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await authApi.verifyOtp({ phone: phoneForOtp, otpCode });
      const data = res.data.data;
      if (data?.user) {
        // Compte existant vérifié par OTP (connexion sans mot de passe)
        login(data.token, data.user);
        closeAuthModal();
        if (data.user?.role === 'ROLE_ADMIN' || data.user?.role === 'ROLE_COLLABORATOR') {
          navigate('/admin', { replace: true });
        }
      } else if (data?.token) {
        // Nouvelle inscription : le compte sera créé à la saisie du mot de passe
        setRegistrationToken(data.token);
        setMode('password');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Code OTP invalide.');
    } finally {
      setLoading(false);
    }
  };

  const handleSetPasswordSubmit = async (password: string) => {
    setError(null);
    if (!registrationToken) {
      setError('Session d’inscription expirée. Veuillez recommencer.');
      setMode('register');
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.completeRegistration({ registrationToken, password });
      const data = res.data.data;
      login(data.token, data.user);
      closeAuthModal();
      if (data.user?.role === 'ROLE_ADMIN' || data.user?.role === 'ROLE_COLLABORATOR') {
        navigate('/admin', { replace: true });
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de l’enregistrement du mot de passe.');
    } finally {
      setLoading(false);
    }
  };

  const modalTitle =
    mode === 'login'
      ? 'Connexion'
      : mode === 'register'
      ? 'Créer un compte'
      : mode === 'otp'
      ? 'Vérification de sécurité'
      : mode === 'password'
      ? 'Créer votre mot de passe'
      : 'Mot de passe oublié';

  const modalSubtitle =
    mode === 'login'
      ? 'Accédez à vos commandes et discussions'
      : mode === 'register'
      ? 'Rejoignez la communauté de seconde main'
      : mode === 'otp'
      ? 'Confirmez votre identité par SMS'
      : mode === 'password'
      ? 'Dernière étape pour activer votre compte'
      : 'Réinitialisez votre mot de passe par OTP SMS';

  return (
    <Modal
      isOpen={isAuthModalOpen}
      onClose={closeAuthModal}
      title={modalTitle}
      subtitle={modalSubtitle}
      maxWidthClassName="max-w-md"
    >
        {/* En-tête */}
        <div className="flex flex-col items-center text-center mb-6">
          <Logo size="md" />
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

        {mode === 'password' && (
          <AuthSetPasswordForm
            loading={loading}
            error={error}
            onSubmit={handleSetPasswordSubmit}
            onSkip={() => setMode('register')}
          />
        )}
    </Modal>
  );
};
