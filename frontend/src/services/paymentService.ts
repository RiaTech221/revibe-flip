/**
 * Service de paiement PayTech (Wave, Orange Money, Free Money) — ReVibe FliP
 */

import api from './httpClient';
import { ContactUnlockInitiation, ContactUnlockStatus, Payment } from '../types';

export interface PaymentInitiationResponse {
  orderId: number;
  orderNumber: string;
  reference: string;
  token: string;
  redirectUrl: string;
  amount: number;
  currency: string;
}

export const paymentApi = {
  initiate: (data: { orderId: number; paymentMethod: string; phoneNumber: string }) =>
    api.post<{ success: boolean; data: PaymentInitiationResponse }>('/payments/initiate', data),
  process: (data: { orderId: number; paymentMethod: string; phoneNumber: string }) =>
    api.post<{ success: boolean; data: PaymentInitiationResponse }>('/payments/initiate', data),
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
