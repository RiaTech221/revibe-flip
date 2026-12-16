/**
 * Écran Panier (CartScreen) ReVibe FliP Mobile
 *
 * Équivalent du CartDrawer web :
 *  * - Liste des articles (pièces uniques, mono-vendeur)
 *  * - Frais de validation 1% et totaux
 *  * - CTA commande : login requis puis tunnel Checkout (1er article,
 *    comme le web qui commande article par article)
 *  * - Vidage du panier et retrait par article
 */

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  Alert,
} from 'react-native';
import { ShoppingBag, Trash2, ArrowRight, CreditCard, X } from 'lucide-react-native';
import { colors, formatPrice } from '../theme/colors';
import { Header } from '../components/common/Header';
import { ImageWithFallback } from '../components/common/ImageWithFallback';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import { featureBlocked } from '../utils/platformStatus';

export const CartScreen = ({ navigation }: any) => {
  const { items, sellerName, subtotal, validationFee, hasUnavailableItems, removeFromCart, clearCart } = useCart();
  const { isAuthenticated } = useAuth();
  const { status: platformStatus } = usePlatformStatus();
  const paymentDisabled = featureBlocked(platformStatus, 'PAYMENT');

  const total = subtotal + validationFee;

  const handleCheckout = () => {
    if (items.length === 0) return;
    if (!isAuthenticated) {
      Alert.alert(
        'Connexion requise',
        'Veuillez vous connecter pour finaliser votre commande.',
        [
          { text: 'Annuler', style: 'cancel' },
          { text: 'Se connecter', onPress: () => navigation.navigate('Login') },
        ]
      );
      return;
    }
    navigation.navigate('Checkout', { product: items[0].product });
  };

  const handleClear = () => {
    Alert.alert('Vider le panier', 'Retirer tous les articles de votre panier ?', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Vider', style: 'destructive', onPress: () => clearCart() },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        title="Mon panier"
        showBack
        onBack={() => navigation.goBack()}
        hideNotifications
        hideCart
      />

      {items.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconWrap}>
            <ShoppingBag size={22} color={colors.textMuted} />
          </View>
          <Text style={styles.emptyTitle}>Votre panier est vide</Text>
          <Text style={styles.emptySubtitle}>
            Explorez le catalogue pour dénicher des pépites.
          </Text>
          <TouchableOpacity
            style={styles.exploreButton}
            onPress={() => navigation.navigate('Catalogue')}
          >
            <Text style={styles.exploreButtonText}>Explorer</Text>
            <ArrowRight size={14} color="#ffffff" />
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
            {sellerName ? (
              <Text style={styles.sellerNote} numberOfLines={1}>
                Articles du vendeur : {sellerName}
              </Text>
            ) : null}

            {items.map((item) => {
              const imageUrl =
                item.product.primaryImage ||
                (item.product.images && item.product.images.length > 0
                  ? item.product.images[0]
                  : null);
              const unavailable =
                item.product.status && item.product.status !== 'ACTIVE';

              return (
                <View key={item.product.id} style={styles.itemRow}>
                  <TouchableOpacity
                    style={styles.itemImageWrap}
                    activeOpacity={0.85}
                    onPress={() =>
                      navigation.navigate('ProductDetail', { productId: item.product.id })
                    }
                  >
                    <ImageWithFallback
                      uri={imageUrl}
                      label={item.product.title}
                      style={styles.itemImage}
                    />
                  </TouchableOpacity>

                  <View style={styles.itemInfo}>
                    <Text style={styles.itemTitle} numberOfLines={2}>
                      {item.product.title}
                    </Text>
                    <Text style={styles.itemPrice}>{formatPrice(item.product.price)}</Text>
                    {unavailable ? (
                      <Text style={styles.unavailableText}>Article indisponible</Text>
                    ) : null}
                  </View>

                  <TouchableOpacity
                    style={styles.removeButton}
                    onPress={() => removeFromCart(item.product.id)}
                    hitSlop={8}
                    accessibilityLabel="Retirer du panier"
                  >
                    <Trash2 size={18} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              );
            })}

            {items.length > 1 ? (
              <TouchableOpacity style={styles.clearButton} onPress={handleClear}>
                <X size={14} color={colors.textSecondary} />
                <Text style={styles.clearButtonText}>Vider le panier</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>

          {/* Résumé + CTA */}
          <View style={styles.summaryContainer}>
            {paymentDisabled && (
              <View style={styles.paymentWarning}>
                <Text style={styles.paymentWarningText}>
                  Les paiements sont temporairement indisponibles.
                </Text>
              </View>
            )}

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Sous-total</Text>
              <Text style={styles.summaryValue}>{formatPrice(subtotal)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Frais de validation (1%)</Text>
              <Text style={styles.summaryValue}>{formatPrice(validationFee)}</Text>
            </View>
            <View style={[styles.summaryRow, styles.totalRow]}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>{formatPrice(total)}</Text>
            </View>

            <TouchableOpacity
              style={[
                styles.checkoutButton,
                (paymentDisabled || hasUnavailableItems) && styles.checkoutButtonDisabled,
              ]}
              onPress={handleCheckout}
              disabled={paymentDisabled || hasUnavailableItems}
            >
              <CreditCard size={16} color="#ffffff" />
              <Text style={styles.checkoutButtonText}>
                Valider la commande & Payer ({formatPrice(subtotal)})
              </Text>
              <ArrowRight size={16} color="#ffffff" />
            </TouchableOpacity>

            <Text style={styles.escrowNote}>
              Paiement séquestré : vos fonds sont conservés jusqu'à la confirmation de réception.
            </Text>
          </View>
        </>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
  },
  exploreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  exploreButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  listContent: {
    padding: 16,
    paddingBottom: 8,
  },
  sellerNote: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 12,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 10,
    marginBottom: 10,
  },
  itemImageWrap: {
    width: 64,
    height: 80,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.borderLight,
  },
  itemImage: {
    width: '100%',
    height: '100%',
  },
  itemInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    lineHeight: 18,
    marginBottom: 4,
  },
  itemPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.primary,
  },
  unavailableText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.danger,
    marginTop: 4,
  },
  removeButton: {
    padding: 8,
  },
  clearButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  clearButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  summaryContainer: {
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    padding: 16,
    paddingBottom: 24,
  },
  paymentWarning: {
    backgroundColor: colors.warningLight,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  paymentWarningText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.warningText,
    textAlign: 'center',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  summaryLabel: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: 10,
    marginTop: 4,
    marginBottom: 14,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },
  totalValue: {
    fontSize: 17,
    fontWeight: '900',
    color: colors.primary,
  },
  checkoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  checkoutButtonDisabled: {
    backgroundColor: colors.border,
    opacity: 0.7,
  },
  checkoutButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
  },
  escrowNote: {
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 15,
  },
});

export default CartScreen;
