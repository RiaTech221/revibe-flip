/**
 * Service Panier Serveur ReVibe FliP Mobile
 *
 * Endpoints /api/cart (mono-vendeur, pièces uniques) — utilisés uniquement
 * lorsque l'utilisateur est authentifié. Le panier invité vit en localStore.
 */

import api from '../api';

export const cartService = {
  getCart: () => api.get('/cart'),
  addToCart: (productId: number, forceReplaceSeller = false) =>
    api.post('/cart/items', { productId, forceReplaceSeller }),
  removeFromCart: (productId: number) =>
    api.delete(`/cart/items/${productId}`),
  clearCart: () => api.delete('/cart'),
};
