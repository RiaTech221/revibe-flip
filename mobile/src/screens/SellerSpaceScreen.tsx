/**
 * Espace Vendeur Mobile ReVibe FliP
 *
 * Centralise la gestion vendeur sur mobile (aligné sur le site Web) :
 * - Annonces publiées et accès direct à la publication / édition
 * - Offres directes négociées (équivalent mobile de SellerOffersTab) avec accès à la discussion
 * - Suivi des ventes et commandes vendeur (équivalent mobile de SellerOrdersTab)
 */

import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  PackagePlus,
  Pencil,
  ShoppingBag,
  Store,
  Tag,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { Header } from '../components/common/Header';
import { ImageWithFallback } from '../components/common/ImageWithFallback';
import { SellerOffersTab, SellerOrdersTab } from '../components/seller';
import type { ChatOffer, Order, Product } from '../types';
import { chatService, sellerService } from '../services';
import { colors, formatPrice } from '../theme/colors';
import { buildChatParamsFromOffer } from '../utils/sellerHelpers';

type SellerTab = 'listings' | 'offers' | 'orders';

export const SellerSpaceScreen = ({ navigation, route }: any) => {
  const { user } = useAuth();
  const profileEligible = route.params?.eligible !== false;
  const initialTab: SellerTab = route.params?.initialTab || 'listings';

  const [activeTab, setActiveTab] = useState<SellerTab>(initialTab);
  const [products, setProducts] = useState<Product[]>([]);
  const [offers, setOffers] = useState<ChatOffer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSellerData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [productsResult, offersResult, ordersResult] = await Promise.allSettled([
        sellerService.getProducts(),
        chatService.getSellerOffers(),
        sellerService.getOrders(),
      ]);

      if (productsResult.status === 'fulfilled') {
        setProducts(productsResult.value);
      }
      if (offersResult.status === 'fulfilled') {
        setOffers(offersResult.value);
      }
      if (ordersResult.status === 'fulfilled') {
        setOrders(ordersResult.value);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSellerData(products.length > 0 || offers.length > 0 || orders.length > 0);
    }, [loadSellerData, products.length, offers.length, orders.length])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadSellerData(true);
  };

  const openListingForm = () => {
    navigation.navigate('MainTabs', {
      screen: 'Vendre',
      params: { skipSellerSpaceRedirect: true, editProduct: undefined, formSessionId: Date.now() },
    });
  };

  const editProduct = (product: Product) => {
    navigation.navigate('EditProduct', { product });
  };

  const handleOpenOfferConversation = (offer: ChatOffer) => {
    navigation.navigate('Chat', buildChatParamsFromOffer(offer, user?.id));
  };

  const handleCancelOffer = (offerId: number) => {
    Alert.alert(
      'Annuler cette offre ?',
      "L'acheteur ne pourra plus accepter cette proposition de prix.",
      [
        { text: 'Garder', style: 'cancel' },
        {
          text: 'Annuler l’offre',
          style: 'destructive',
          onPress: async () => {
            try {
              await chatService.cancelOffer(offerId);
              await loadSellerData(true);
            } catch (err: any) {
              Alert.alert(
                'Erreur',
                err?.response?.data?.message || "Impossible d'annuler cette offre."
              );
            }
          },
        },
      ]
    );
  };

  const handleAcceptOrder = async (orderId: number) => {
    try {
      await sellerService.acceptOrder(orderId);
      Alert.alert('Commande acceptée', 'Vous pouvez préparer le colis pour la remise au livreur.');
      await loadSellerData(true);
    } catch (err: any) {
      Alert.alert('Erreur', err?.response?.data?.message || "Impossible d'accepter la commande.");
    }
  };

  const handleRefuseOrder = (orderId: number) => {
    Alert.alert(
      'Refuser cette commande ?',
      "L'acheteur sera remboursé intégralement depuis le séquestre.",
      [
        { text: 'Retour', style: 'cancel' },
        {
          text: 'Refuser',
          style: 'destructive',
          onPress: async () => {
            try {
              await sellerService.refuseOrder(orderId);
              await loadSellerData(true);
            } catch (err: any) {
              Alert.alert(
                'Erreur',
                err?.response?.data?.message || 'Impossible de refuser la commande.'
              );
            }
          },
        },
      ]
    );
  };

  const handleMarkReadyForPickup = async (orderId: number) => {
    try {
      await sellerService.markReadyForPickup(orderId);
      Alert.alert('Colis signalé', 'Le colis est marqué comme remis au livreur.');
      await loadSellerData(true);
    } catch (err: any) {
      Alert.alert(
        'Erreur',
        err?.response?.data?.message || 'Impossible de mettre à jour la livraison.'
      );
    }
  };

  const handleOpenOrderDetail = (order: Order) => {
    navigation.navigate('OrderDetail', { orderId: order.id, order });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header title="Espace Vendeur" showBack onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={styles.hero}>
          <View style={styles.storeIcon}>
            <Store size={28} color={colors.primary} />
          </View>
          <Text style={styles.eyebrow}>VOTRE BOUTIQUE REVIBE</Text>
          <Text style={styles.title}>Bienvenue{user?.firstName ? `, ${user.firstName}` : ''} !</Text>
          <Text style={styles.description}>
            {profileEligible
              ? 'Gérez vos annonces, vos offres négociées et le suivi de vos ventes sous séquestre.'
              : 'Consultez votre espace vendeur et complétez vos coordonnées avant de publier.'}
          </Text>
          <View style={[styles.readyBadge, !profileEligible && styles.incompleteBadge]}>
            {profileEligible ? (
              <BadgeCheck size={16} color={colors.success} />
            ) : (
              <AlertCircle size={16} color="#B45309" />
            )}
            <Text style={[styles.readyText, !profileEligible && styles.incompleteText]}>
              {profileEligible ? 'Profil vendeur complet' : 'Coordonnées à compléter avant de publier'}
            </Text>
          </View>
        </View>

        <View style={styles.actionCard}>
          <View style={styles.actionIcon}>
            <PackagePlus size={22} color={colors.primary} />
          </View>
          <View style={styles.actionCopy}>
            <Text style={styles.actionTitle}>Mettre un article en vente</Text>
            <Text style={styles.actionDescription}>
              {profileEligible
                ? 'Ajoutez vos photos, décrivez l’article et fixez votre prix.'
                : 'Complétez les informations demandées avant de publier votre article.'}
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Vendre un article"
            style={styles.actionButton}
            onPress={openListingForm}
            activeOpacity={0.85}
          >
            <Text style={styles.actionButtonText}>Vendre</Text>
            <ArrowRight size={18} color={colors.white} />
          </TouchableOpacity>
        </View>

        {/* Barre d'onglets Espace Vendeur : Annonces / Offres / Ventes */}
        <View style={styles.tabsContainer}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'listings' && styles.tabButtonActive]}
            onPress={() => setActiveTab('listings')}
            activeOpacity={0.8}
          >
            <Store
              size={14}
              color={activeTab === 'listings' ? colors.white : colors.textSecondary}
            />
            <Text style={[styles.tabText, activeTab === 'listings' && styles.tabTextActive]}>
              Annonces ({products.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'offers' && styles.tabButtonActive]}
            onPress={() => setActiveTab('offers')}
            activeOpacity={0.8}
          >
            <Tag
              size={14}
              color={activeTab === 'offers' ? colors.white : colors.textSecondary}
            />
            <Text style={[styles.tabText, activeTab === 'offers' && styles.tabTextActive]}>
              Offres ({offers.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'orders' && styles.tabButtonActive]}
            onPress={() => setActiveTab('orders')}
            activeOpacity={0.8}
          >
            <ShoppingBag
              size={14}
              color={activeTab === 'orders' ? colors.white : colors.textSecondary}
            />
            <Text style={[styles.tabText, activeTab === 'orders' && styles.tabTextActive]}>
              Ventes ({orders.length})
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tabContentSection}>
          {activeTab === 'listings' && (
            <>
              <Text style={styles.sectionTitle}>Mes annonces</Text>
              {loading ? (
                <ActivityIndicator color={colors.primary} style={styles.listingsLoading} />
              ) : products.length === 0 ? (
                <Text style={styles.emptyListings}>Vos articles publiés apparaîtront ici.</Text>
              ) : (
                products.map((product) => (
                  <View key={product.id} style={styles.productRow}>
                    <ImageWithFallback
                      uri={product.primaryImage || product.images?.[0]}
                      label={product.title}
                      style={styles.productImage}
                    />
                    <View style={styles.productCopy}>
                      <Text style={styles.productTitle} numberOfLines={1}>
                        {product.title}
                      </Text>
                      <Text style={styles.productPrice}>{formatPrice(product.price)}</Text>
                      <Text style={styles.productStatus}>
                        {product.status === 'ACTIVE'
                          ? 'En vente'
                          : product.status === 'SOLD'
                          ? 'Vendu'
                          : product.status === 'DRAFT'
                          ? 'Brouillon'
                          : 'Indisponible'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Modifier ${product.title}`}
                      style={styles.editProductButton}
                      onPress={() => editProduct(product)}
                    >
                      <Pencil size={17} color={colors.primary} />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </>
          )}

          {activeTab === 'offers' && (
            <>
              <Text style={styles.sectionTitle}>Offres directes</Text>
              <SellerOffersTab
                offers={offers}
                loading={loading}
                onOpenConversation={handleOpenOfferConversation}
                onCancelOffer={handleCancelOffer}
              />
            </>
          )}

          {activeTab === 'orders' && (
            <>
              <Text style={styles.sectionTitle}>Suivi des ventes & commandes</Text>
              <SellerOrdersTab
                orders={orders}
                loading={loading}
                onAcceptOrder={handleAcceptOrder}
                onRefuseOrder={handleRefuseOrder}
                onMarkReadyForPickup={handleMarkReadyForPickup}
                onOpenOrderDetail={handleOpenOrderDetail}
              />
            </>
          )}
        </View>

        <TouchableOpacity
          style={styles.editProfileButton}
          onPress={() => navigation.navigate('EditProfile')}
          activeOpacity={0.75}
        >
          <Pencil size={17} color={colors.primary} />
          <Text style={styles.editProfileText}>Modifier mes coordonnées</Text>
          <ArrowRight size={16} color={colors.primary} />
        </TouchableOpacity>

        <View style={styles.tipCard}>
          <Text style={styles.tipTitle}>Un conseil pour bien commencer</Text>
          <Text style={styles.tipText}>
            Des photos lumineuses et une description précise aident les acheteurs à choisir votre article.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: { padding: 18, paddingBottom: 36 },
  hero: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingVertical: 24,
  },
  storeIcon: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  title: { color: colors.textPrimary, fontSize: 24, fontWeight: '900', marginTop: 6, textAlign: 'center' },
  description: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 6,
    maxWidth: 310,
    textAlign: 'center',
  },
  readyBadge: {
    alignItems: 'center',
    backgroundColor: colors.successLight,
    borderRadius: 20,
    flexDirection: 'row',
    gap: 7,
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  readyText: { color: '#047857', fontSize: 12, fontWeight: '700' },
  incompleteBadge: { backgroundColor: colors.warningLight },
  incompleteText: { color: '#92400E' },
  actionCard: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    marginTop: 14,
    padding: 16,
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  actionCopy: { marginBottom: 14 },
  actionTitle: { color: colors.textPrimary, fontSize: 17, fontWeight: '800' },
  actionDescription: { color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 4 },
  actionButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 13,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 9,
    paddingVertical: 13,
  },
  actionButtonText: { color: colors.white, fontSize: 15, fontWeight: '800' },
  tabsContainer: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    marginTop: 18,
    padding: 5,
  },
  tabButton: {
    alignItems: 'center',
    borderRadius: 10,
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 10,
  },
  tabButtonActive: {
    backgroundColor: colors.primary,
  },
  tabText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '800',
  },
  tabTextActive: {
    color: colors.white,
  },
  tabContentSection: {
    marginTop: 18,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 10,
  },
  listingsLoading: { padding: 20 },
  emptyListings: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    color: colors.textSecondary,
    padding: 16,
  },
  productRow: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    marginBottom: 9,
    padding: 10,
  },
  productImage: { backgroundColor: colors.background, borderRadius: 10, height: 64, width: 64 },
  productCopy: { flex: 1, minWidth: 0 },
  productTitle: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  productPrice: { color: colors.primary, fontSize: 13, fontWeight: '800', marginTop: 3 },
  productStatus: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  editProductButton: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: 10,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  editProfileButton: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 9,
    marginTop: 16,
    paddingHorizontal: 15,
    paddingVertical: 13,
  },
  editProfileText: { color: colors.primary, flex: 1, fontSize: 13, fontWeight: '700' },
  tipCard: {
    backgroundColor: '#F3E8FF',
    borderRadius: 16,
    marginTop: 16,
    padding: 16,
  },
  tipTitle: { color: colors.primaryDark, fontSize: 14, fontWeight: '800' },
  tipText: { color: colors.primaryDark, fontSize: 13, lineHeight: 19, marginTop: 5 },
});

export default SellerSpaceScreen;
