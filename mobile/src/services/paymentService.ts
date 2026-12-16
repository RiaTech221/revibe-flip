/**
 * Service de paiement PayTech Mobile — ReVibe FliP
 */

import api from '../api';
import { ContactUnlockInitiation, ContactUnlockStatus, PaymentMethod } from '../types';

export interface PaymentInitializationPayload {
  orderId: number;
  paymentMethod: PaymentMethod;
  phoneNumber?: string;
}

export interface PaymentInitiationResponse {
  orderId: number;
  orderNumber: string;
  reference: string;
  token: string;
  redirectUrl: string;
  amount: number;
  currency: string;
}

export const paymentService = {
  initializePayment: async (payload: PaymentInitializationPayload): Promise<PaymentInitiationResponse> => {
    const res = await api.post('/payments/initiate', payload);
    return res.data?.data;
  },

  verifyPaymentStatus: async (orderId: number) => {
    const res = await api.get(`/payments/order/${orderId}/verify`);
    return res.data?.data;
  },

  getPaymentStatus: async (orderId: number) => {
    const res = await api.get(`/payments/order/${orderId}`);
    return res.data?.data;
  },
};

export const contactUnlockService = {
  getSellerStatus: async (sellerId: number): Promise<ContactUnlockStatus> => {
    const res = await api.get(`/contact-unlock/seller/${sellerId}`);
    return res.data?.data;
  },

  initiate: async (payload: {
    sellerId: number;
    productId?: number;
    conversationId?: number;
    paymentMethod: PaymentMethod;
    phoneNumber: string;
  }): Promise<ContactUnlockInitiation> => {
    const res = await api.post('/contact-unlock/initiate', payload);
    return res.data?.data;
  },

  verify: async (reference: string): Promise<ContactUnlockStatus> => {
    const res = await api.get(`/contact-unlock/verify/${encodeURIComponent(reference)}`);
    return res.data?.data;
  },
};

export default paymentService;
