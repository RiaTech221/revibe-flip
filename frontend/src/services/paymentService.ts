/**
 * Service de paiement PayTech (Wave, Orange Money, Free Money) — ReVibe FliP
 */

import api from './httpClient';
import { ContactUnlockInitiation, ContactUnlockStatus, Payment, WavePaymentConfig } from '../types';

export interface PaymentInitiationResponse {
  orderId: number;
  orderNumber: string;
  reference: string;
  token?: string;
  redirectUrl?: string | null;
  amount: number;
  currency: string;
  providerMode?: string;
  merchantName?: string;
  merchantPhone?: string;
  instructionsText?: string;
  paymentLink?: string | null;
  waveLinkAvailable?: boolean;
}

export interface SubmitWaveProofPayload {
  waveTransactionReference?: string;
  proofImageUrl?: string;
  payerPhoneNumber?: string;
  buyerNotes?: string;
}

export const paymentApi = {
  getWaveConfig: (params?: { amount?: number; orderNumber?: string }) =>
    api.get<{ success: boolean; data: WavePaymentConfig }>('/payments/wave-config', { params }),
  initiate: (data: { orderId: number; paymentMethod: string; phoneNumber: string }) =>
    api.post<{ success: boolean; data: PaymentInitiationResponse }>('/payments/initiate', data),
  process: (data: { orderId: number; paymentMethod: string; phoneNumber: string }) =>
    api.post<{ success: boolean; data: PaymentInitiationResponse }>('/payments/initiate', data),
  submitWaveProof: (orderId: number, data: SubmitWaveProofPayload) =>
    api.post<{ success: boolean; data: Payment }>(`/payments/order/${orderId}/submit-wave-proof`, data),
  verifyByOrder: (orderId: number) =>
    api.get<{ success: boolean; data: Payment }>(`/payments/order/${orderId}/verify`),
  cancelByOrder: (orderId: number) =>
    api.post<{ success: boolean; data: Payment }>(`/payments/order/${orderId}/cancel`),
  getByOrder: (orderId: number) =>
    api.get<{ success: boolean; data: Payment }>(`/payments/order/${orderId}`),
};

export const contactUnlockApi = {
  getSellerStatus: (sellerId: number) =>
    api.get<{ success: boolean; data: ContactUnlockStatus }>(`/contact-unlock/seller/${sellerId}`),
  initiate: (data: {
    sellerId: number;
    productId?: number;
    conversationId?: number;
    paymentMethod: string;
    phoneNumber: string;
  }) =>
    api.post<{ success: boolean; data: ContactUnlockInitiation; message?: string }>(
      '/contact-unlock/initiate',
      data
    ),
  verify: (reference: string) =>
    api.get<{ success: boolean; data: ContactUnlockStatus }>(
      `/contact-unlock/verify/${encodeURIComponent(reference)}`
    ),
};
