/**
 * Service de Chat et Négociation d'Offres Mobile ReVibe FliP
 * 
 * Pilote les échanges de messagerie et propositions de prix sous séquestre :
 *  * - getConversations : liste des discussions actives avec badges de non-lus
 *  * - getMessages : historique chronologique d'une conversation
 *  * - sendMessage : envoi d'un message texte
 *  * - makeOffer : proposition d'un prix négocié avec expiration 24h
 *  * - respondOffer : acceptation ou refus d'une offre de prix par le vendeur
 */

import api from '../api';
import { Conversation, Message, ChatOffer } from '../types';

export const chatService = {
  getConversations: async (): Promise<Conversation[]> => {
    const res = await api.get('/messages/conversations');
    return res.data?.data || [];
  },

  getOrCreateConversation: async (productId: number, initialMessage = 'Je suis intéressé'): Promise<Conversation> => {
    const res = await api.post('/messages/conversations', { productId, initialMessage });
    return res.data?.data;
  },

  getMessages: async (conversationId: number): Promise<Message[]> => {
    const res = await api.get(`/messages/conversations/${conversationId}`);
    return res.data?.data || [];
  },

  getUnreadCount: async (): Promise<number> => {
    const res = await api.get('/messages/unread-count');
    return res.data?.data ?? 0;
  },

  markAsRead: async (conversationId: number): Promise<number> => {
    const res = await api.post(`/messages/conversations/${conversationId}/read`);
    return res.data?.data ?? 0;
  },

  sendMessage: async (conversationId: number, content: string): Promise<Message> => {
    const res = await api.post('/messages/send', { conversationId, content });
    return res.data?.data;
  },

  getOffers: async (conversationId: number): Promise<ChatOffer[]> => {
    const res = await api.get(`/chat-offers/conversation/${conversationId}`);
    return res.data?.data || [];
  },

  getSellerOffers: async (): Promise<ChatOffer[]> => {
    const res = await api.get('/chat-offers/seller');
    return res.data?.data || [];
  },

  createOffer: async (data: {
    conversationId: number;
    productId: number;
    agreedPrice: number;
    deliveryMode?: string;
    deliveryFee?: number;
    validityHours?: number;
  }): Promise<ChatOffer> => {
    const res = await api.post('/chat-offers', {
      // deliveryMode valide côté backend (HOME_DELIVERY / DIRECT_HANDOVER) ;
      // deliveryFee omis : le backend le calcule (2000 FCFA à domicile, 0 en main propre).
      deliveryMode: 'HOME_DELIVERY',
      validityHours: 24,
      ...data,
    });
    return res.data?.data;
  },

  acceptOffer: async (offerId: number): Promise<ChatOffer> => {
    const res = await api.post(`/chat-offers/${offerId}/accept`);
    return res.data?.data;
  },

  rejectOffer: async (offerId: number): Promise<ChatOffer> => {
    const res = await api.post(`/chat-offers/${offerId}/decline`);
    return res.data?.data;
  },

  cancelOffer: async (offerId: number): Promise<ChatOffer> => {
    const res = await api.post(`/chat-offers/${offerId}/cancel`);
    return res.data?.data;
  },
};

export default chatService;
