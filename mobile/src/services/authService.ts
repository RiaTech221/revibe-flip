/**
 * Service d'Authentification Mobile ReVibe FliP
 * 
 * Gère les requêtes d'authentification et gestion de session :
 *  * - login : connexion par téléphone/email et récupération du token JWT
 *  * - register : inscription d'un nouvel utilisateur avec pays d'Afrique de l'Ouest/Centrale
 *  * - getProfile : récupération du profil complet (Trust Score, note, pays)
 */

import api from '../api';
import { User } from '../types';
import { buildTurnstileConfig } from '../utils/turnstileHelpers';

export interface LoginCredentials {
  identifier?: string;
  email?: string;
  phoneNumber?: string;
  password?: string;
}

export interface RegisterPayload {
  firstName?: string;
  lastName?: string;
  fullName?: string;
  phone?: string;
  phoneNumber?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  countryCode?: string;
  role?: string;
}

export interface AuthResponse {
  token: string;
  refreshToken?: string;
  user: User;
}

export const authService = {
  login: async (credentials: LoginCredentials, turnstileToken?: string): Promise<AuthResponse> => {
    const res = await api.post('/auth/login', credentials, buildTurnstileConfig(turnstileToken));
    return res.data?.data;
  },

  register: async (payload: RegisterPayload, turnstileToken?: string): Promise<AuthResponse> => {
    const res = await api.post('/auth/register', payload, buildTurnstileConfig(turnstileToken));
    return res.data?.data;
  },

  verifyOtp: async (payload: { phone: string; otpCode: string }): Promise<AuthResponse> => {
    const res = await api.post('/auth/verify-otp', payload);
    return res.data?.data;
  },

  skipOtp: async (phone: string): Promise<AuthResponse> => {
    const res = await api.post(`/auth/skip-otp?phone=${encodeURIComponent(phone)}`);
    return res.data?.data;
  },

  completeRegistration: async (payload: {
    registrationToken: string;
    password: string;
  }): Promise<AuthResponse> => {
    const res = await api.post('/auth/complete-registration', payload);
    return res.data?.data;
  },

  resendOtp: async (phone: string, turnstileToken?: string): Promise<void> => {
    await api.post(
      `/auth/resend-otp?phone=${encodeURIComponent(phone)}`,
      undefined,
      buildTurnstileConfig(turnstileToken)
    );
  },

  setPassword: async (payload: { password: string; currentPassword?: string }): Promise<User> => {
    const res = await api.post('/auth/set-password', payload);
    return res.data?.data;
  },

  forgotPassword: async (phone: string): Promise<string | undefined> => {
    const res = await api.post('/auth/forgot-password', { phone });
    return res.data?.message;
  },

  verifyResetOtp: async (payload: { phone: string; otpCode: string }): Promise<string | undefined> => {
    const res = await api.post('/auth/verify-reset-otp', payload);
    return res.data?.message;
  },

  resetPassword: async (payload: {
    phone: string;
    otpCode: string;
    newPassword: string;
  }): Promise<string | undefined> => {
    const res = await api.post('/auth/reset-password', payload);
    return res.data?.message;
  },

  skipResetOtp: async (payload: {
    phone: string;
    newPassword: string;
  }): Promise<string | undefined> => {
    const res = await api.post('/auth/skip-reset-otp', payload);
    return res.data?.message;
  },

  logout: async (refreshToken?: string | null): Promise<void> => {
    await api.post('/auth/logout', refreshToken ? { refreshToken } : {});
  },

  getProfile: async (): Promise<User> => {
    const res = await api.get('/auth/me');
    return res.data?.data;
  },
};

export default authService;
