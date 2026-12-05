/**
 * Services du parcours vendeur mobile : éligibilité et coordonnées de profil.
 */

import api from '../api';
import type { Order, Product } from '../types';

export interface SellerEligibility {
  eligible: boolean;
  alreadySeller: boolean;
  missingFields: string[];
  invalidFields: Record<string, string>;
  message?: string;
}

export interface SellerProfileUpdate {
  firstName: string;
  lastName: string;
  email: string;
  city: string;
  address: string;
}

export interface SellerProductUpdate {
  title: string;
  description: string;
  price: number;
  originalPrice?: number;
  categoryId: number;
  condition: Product['condition'];
  brand?: string;
  size?: string;
  color?: string;
  defects?: string;
  measurements?: string;
  locationCity?: string;
  images: string[];
  isDraft?: boolean;
}

export interface SellerTransaction {
  id: number;
  orderId?: number;
  orderNumber?: string;
  productTitle?: string;
  amount: number;
  commission?: number;
  netAmount?: number;
  status: string;
  escrowStatus?: string;
  createdAt?: string;
}

export interface SellerTransactionSummary {
  totalRevenue?: number;
  totalNetEarnings?: number;
  escrowLockedAmount?: number;
  availableBalance?: number;
  completedOrdersCount?: number;
}

export const sellerService = {
  getEligibility: async (): Promise<SellerEligibility> => {
    const res = await api.get('/seller/eligibility');
    return res.data?.data;
  },

  updateProfile: async (profile: SellerProfileUpdate): Promise<void> => {
    await api.put('/users/profile', profile);
  },

  getProducts: async (): Promise<Product[]> => {
    const res = await api.get('/seller/products', { params: { page: 0, size: 50 } });
    return res.data?.data?.content || [];
  },

  updateProduct: async (id: number, product: SellerProductUpdate): Promise<Product> => {
    const res = await api.put(`/seller/products/${id}`, product);
    return res.data?.data;
  },

  toggleProductStatus: async (id: number, status: 'ACTIVE' | 'INACTIVE'): Promise<Product> => {
    const res = await api.put(`/seller/products/${id}/status`, null, {
      params: { status },
    });
    return res.data?.data;
  },

  deleteProduct: async (id: number): Promise<void> => {
    await api.delete(`/seller/products/${id}`);
  },

  getOrders: async (page = 0, size = 50): Promise<Order[]> => {
    const res = await api.get('/seller/orders', { params: { page, size } });
    const data = res.data?.data;
    if (Array.isArray(data)) {
      return data;
    }
    return data?.content || [];
  },

  acceptOrder: async (orderId: number): Promise<Order> => {
    const res = await api.put(`/seller/orders/${orderId}/accept`);
    return res.data?.data;
  },

  refuseOrder: async (orderId: number, reason?: string): Promise<Order> => {
    const query = reason ? `?reason=${encodeURIComponent(reason)}` : '';
    const res = await api.put(`/seller/orders/${orderId}/refuse${query}`);
    return res.data?.data;
  },

  markReadyForPickup: async (orderId: number): Promise<Order> => {
    const res = await api.put(`/seller/orders/${orderId}/ready-for-pickup`);
    return res.data?.data;
  },

  getTransactions: async (page = 0, size = 30): Promise<SellerTransaction[]> => {
    const res = await api.get('/seller/transactions', { params: { page, size } });
    const data = res.data?.data;
    if (Array.isArray(data)) return data;
    return data?.content || [];
  },

  getTransactionSummary: async (): Promise<SellerTransactionSummary | null> => {
    const res = await api.get('/seller/transactions/summary');
    return res.data?.data || null;
  },
};

export default sellerService;
