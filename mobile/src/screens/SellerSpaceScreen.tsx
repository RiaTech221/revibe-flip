/**
 * Espace Vendeur Mobile ReVibe FliP
 *
 * Centralise la gestion vendeur sur mobile (aligné sur le site Web) :
 * - Annonces publiées : filtres par statut, création, modification, masquer/réactiver et suppression
 * - Offres directes négociées (équivalent mobile de SellerOffersTab) avec accès à la discussion
 * - Suivi des ventes et commandes vendeur (équivalent mobile de SellerOrdersTab)
 */

import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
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
  DollarSign,
  Eye,
  EyeOff,
  PackagePlus,
  Pencil,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { Header } from '../components/common/Header';
import { ImageWithFallback } from '../components/common/ImageWithFallback';
import { ToastBanner } from '../components/common/ToastBanner';
import {
  SellerOffersTab,
  SellerOrdersTab,
  SellerFinancesTab,
  EditListingModal,
} from '../components/seller';
import type { Category, ChatOffer, Order, Product } from '../types';
import { chatService, productService, sellerService } from '../services';
import type { SellerTransaction, SellerTransactionSummary } from '../services/sellerService';
import { colors, formatPrice } from '../theme/colors';
import {
  SELLER_LISTING_FILTERS,
  SellerListingFilter,
  buildChatParamsFromOffer,
  canToggleProductStatus,
  extractApiError,
  filterSellerProducts,
  getNextProductToggleStatus,
  getProductStatusLabel,
  hasActiveOrderForProduct,
} from '../utils/sellerHelpers';

type SellerTab = 'listings' | 'offers' | 'orders' | 'finances';

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

export const SellerSpaceScreen = ({ navigation, route }: any) => {
  const { user } = useAuth();
  const profileEligible = route.params?.eligible !== false;
  const initialTab: SellerTab = route.params?.initialTab || 'listings';

  const [activeTab, setActiveTab] = useState<SellerTab>(initialTab);
  const [listingFilter, setListingFilter] = useState<SellerListingFilter>('ALL');
  const [products, setProducts] = useState<Product[]>([]);
  const [offers, setOffers] = useState<ChatOffer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<SellerTransaction[]>([]);
  const [financeSummary, setFinanceSummary] = useState<SellerTransactionSummary | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyProductId, setBusyProductId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const loadSellerData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [productsResult, offersResult, ordersResult, categoriesResult, txResult, summaryResult] =
        await Promise.allSettled([
          sellerService.getProducts(),
          chatService.getSellerOffers(),
          sellerService.getOrders(),
          productService.getCategories(),
          sellerService.getTransactions(),
          sellerService.getTransactionSummary(),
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
      if (categoriesResult.status === 'fulfilled') {
        setCategories(categoriesResult.value);
      }
      if (txResult.status === 'fulfilled') {
        setTransactions(txResult.value);
      }
      if (summaryResult.status === 'fulfilled') {
        setFinanceSummary(summaryResult.value);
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

  const filteredProducts = useMemo(
    () => filterSellerProducts(products, listingFilter),
    [products, listingFilter]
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
    setEditingProduct(product);
  };

  const executeToggleProductStatus = async (product: Product, nextStatus: 'ACTIVE' | 'INACTIVE') => {
    setBusyProductId(product.id);
    setFeedback(null);
    try {
      const updated = await sellerService.toggleProductStatus(product.id, nextStatus);
      setProducts((prev) =>
        prev.map((item) =>
          item.id === product.id ? { ...item, ...(updated || {}), status: nextStatus } : item
        )
      );
      setFeedback({
        type: 'success',
        message:
          nextStatus === 'ACTIVE'
            ? `« ${product.title} » est de nouveau en vente.`
            : `« ${product.title} » a été masquée du catalogue.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, "Impossible de modifier le statut de l'annonce."),
      });
    } finally {
      setBusyProductId(null);
    }
  };

  const handleToggleProductStatus = (product: Product) => {
    if (!canToggleProductStatus(product)) return;
    const nextStatus = getNextProductToggleStatus(product.status);
    setFeedback(null);
    setConfirmDialog({
      title: nextStatus === 'INACTIVE' ? 'Désactiver cette annonce ?' : 'Réactiver cette annonce ?',
      message:
        nextStatus === 'INACTIVE'
          ? `« ${product.title} » ne sera plus visible dans le catalogue tant qu'elle reste masquée.`
          : `« ${product.title} » redeviendra visible et disponible à l'achat dans le catalogue.`,
      confirmLabel: nextStatus === 'INACTIVE' ? 'Désactiver' : 'Réactiver',
      onConfirm: async () => {
        await executeToggleProductStatus(product, nextStatus);
      },
    });
  };

  const handleRequestDeleteProduct = (product: Product) => {
    setFeedback(null);
    setConfirmDialog({
      title: 'Supprimer cette annonce ?',
      message: `Voulez-vous vraiment supprimer « ${product.title} » ? Cette action est définitive.`,
      confirmLabel: 'Supprimer',
      onConfirm: async () => {
        try {
          await sellerService.deleteProduct(product.id);
          setProducts((prev) => prev.filter((item) => item.id !== product.id));
          setFeedback({
            type: 'success',
            message: `« ${product.title} » a été supprimée.`,
          });
        } catch (err: any) {
          setFeedback({
            type: 'error',
            message: extractApiError(err, "Impossible de supprimer l'annonce (une commande est peut-être liée)."),
          });
        }
      },
    });
  };

  const handleOpenOfferConversation = (offer: ChatOffer) => {
    navigation.navigate('Chat', buildChatParamsFromOffer(offer, user?.id));
  };

  const handleCancelOffer = (offerId: number) => {
    setFeedback(null);
    setConfirmDialog({
      title: 'Annuler cette offre ?',
      message: "L'acheteur ne pourra plus accepter cette proposition de prix.",
      confirmLabel: 'Annuler l’offre',
      onConfirm: async () => {
        try {
          await chatService.cancelOffer(offerId);
          setFeedback({ type: 'success', message: 'Offre annulée.' });
          await loadSellerData(true);
        } catch (err: any) {
          setFeedback({
            type: 'error',
            message: extractApiError(err, "Impossible d'annuler cette offre."),
          });
        }
      },
    });
  };

  const handleAcceptOrder = async (orderId: number) => {
    setFeedback(null);
    try {
      await sellerService.acceptOrder(orderId);
      setFeedback({
        type: 'success',
        message: 'Commande acceptée ! Vous pouvez préparer le colis pour la remise au livreur.',
      });
      await loadSellerData(true);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, "Impossible d'accepter la commande."),
      });
    }
  };

  const handleRefuseOrder = (orderId: number) => {
    setFeedback(null);
    setConfirmDialog({
      title: 'Refuser cette commande ?',
      message: "L'acheteur sera remboursé intégralement depuis le séquestre.",
      confirmLabel: 'Refuser',
      onConfirm: async () => {
        try {
          await sellerService.refuseOrder(orderId);
          setFeedback({ type: 'success', message: 'Commande refusée.' });
          await loadSellerData(true);
        } catch (err: any) {
          setFeedback({
            type: 'error',
            message: extractApiError(err, 'Impossible de refuser la commande.'),
          });
        }
      },
    });
  };

  const handleMarkReadyForPickup = async (orderId: number) => {
    setFeedback(null);
    try {
      await sellerService.markReadyForPickup(orderId);
      setFeedback({
        type: 'success',
        message: 'Le colis est marqué comme remis au livreur.',
      });
      await loadSellerData(true);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: extractApiError(err, 'Impossible de mettre à jour la livraison.'),
      });
    }
  };

  const handleOpenOrderDetail = (order: Order) => {
    navigation.navigate('OrderDetail', { orderId: order.id, order });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        title="Espace Vendeur"
        showBack
        onBack={() => {
          if (navigation.canGoBack()) {
            navigation.goBack();
          } else {
            navigation.navigate('MainTabs', { screen: 'Profil' });
          }
        }}
      />

      {/* ===== TOAST FLOTTANT — toujours visible, hors ScrollView ===== */}
      <ToastBanner
        feedback={feedback}
        onDismiss={() => setFeedback(null)}
      />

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
            <Text
              style={[styles.tabText, activeTab === 'listings' && styles.tabTextActive]}
              numberOfLines={1}
            >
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
            <Text
              style={[styles.tabText, activeTab === 'offers' && styles.tabTextActive]}
              numberOfLines={1}
            >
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
            <Text
              style={[styles.tabText, activeTab === 'orders' && styles.tabTextActive]}
              numberOfLines={1}
            >
              Ventes ({orders.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'finances' && styles.tabButtonActive]}
            onPress={() => setActiveTab('finances')}
            activeOpacity={0.8}
          >
            <DollarSign
              size={14}
              color={activeTab === 'finances' ? colors.white : colors.textSecondary}
            />
            <Text
              style={[styles.tabText, activeTab === 'finances' && styles.tabTextActive]}
              numberOfLines={1}
            >
              Finances
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tabContentSection}>
          {activeTab === 'listings' && (
            <>
              <Text style={styles.sectionTitle}>Mes annonces</Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}
              >
                {SELLER_LISTING_FILTERS.map((filter) => {
                  const selected = listingFilter === filter.id;
                  const count =
                    filter.id === 'ALL'
                      ? products.length
                      : products.filter((p) => p.status === filter.id).length;
                  return (
                    <TouchableOpacity
                      key={filter.id}
                      onPress={() => setListingFilter(filter.id)}
                      style={[styles.filterPill, selected && styles.filterPillActive]}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.filterText, selected && styles.filterTextActive]}>
                        {filter.label} ({count})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {loading ? (
                <ActivityIndicator color={colors.primary} style={styles.listingsLoading} />
              ) : filteredProducts.length === 0 ? (
                <Text style={styles.emptyListings}>
                  {products.length === 0
                    ? 'Vos articles publiés apparaîtront ici.'
                    : 'Aucune annonce trouvée pour ce filtre.'}
                </Text>
              ) : (
                filteredProducts.map((product) => {
                  const isBusy = busyProductId === product.id;
                  const lockedByActiveOrder = hasActiveOrderForProduct(product.id, orders);
                  const toggleAllowed = canToggleProductStatus(product) && !lockedByActiveOrder;
                  const isActive = product.status === 'ACTIVE';

                  return (
                    <View key={product.id} style={styles.productCard}>
                      <View style={styles.productRow}>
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
                          <View
                            style={[
                              styles.statusPill,
                              isActive
                                ? styles.statusActivePill
                                : product.status === 'SOLD'
                                ? styles.statusSoldPill
                                : styles.statusMutedPill,
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusPillText,
                                isActive
                                  ? styles.statusActiveText
                                  : product.status === 'SOLD'
                                  ? styles.statusSoldText
                                  : styles.statusMutedText,
                              ]}
                            >
                              {getProductStatusLabel(product.status)}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <View style={styles.productActionsRow}>
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={`Modifier ${product.title}`}
                          style={styles.actionPill}
                          onPress={() => editProduct(product)}
                          disabled={isBusy}
                        >
                          <Pencil size={14} color={colors.textPrimary} />
                          <Text style={styles.actionPillText}>Modifier</Text>
                        </TouchableOpacity>

                        {toggleAllowed ? (
                          <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={`${isActive ? 'Masquer' : 'Activer'} ${product.title}`}
                            style={styles.togglePill}
                            onPress={() => handleToggleProductStatus(product)}
                            disabled={isBusy}
                          >
                            {isBusy ? (
                              <ActivityIndicator size="small" color={colors.primary} />
                            ) : isActive ? (
                              <EyeOff size={14} color={colors.primary} />
                            ) : (
                              <Eye size={14} color={colors.primary} />
                            )}
                            <Text style={styles.togglePillText}>
                              {isActive ? 'Masquer' : 'Activer'}
                            </Text>
                          </TouchableOpacity>
                        ) : (
                          /* Annonce verrouillée (SOLD/RESERVED ou commande active) */
                          <View style={styles.lockedPill}>
                            <Text style={styles.lockedPillText}>
                              {product.status === 'SOLD'
                                ? 'Vendue'
                                : product.status === 'RESERVED'
                                ? 'Réservée'
                                : 'Commande active'}
                            </Text>
                          </View>
                        )}

                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={`Supprimer ${product.title}`}
                          style={styles.deletePill}
                          onPress={() => handleRequestDeleteProduct(product)}
                          disabled={isBusy}
                        >
                          <Trash2 size={14} color={colors.danger} />
                          <Text style={styles.deletePillText}>Supprimer</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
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

          {activeTab === 'finances' && (
            <>
              <Text style={styles.sectionTitle}>Finances & Gains</Text>
              <SellerFinancesTab
                summary={financeSummary}
                transactions={transactions}
                orders={orders}
                onOpenOrderById={(orderId) => navigation.navigate('OrderDetail', { orderId })}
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

      <EditListingModal
        visible={Boolean(editingProduct)}
        product={editingProduct}
        categories={categories}
        onClose={() => setEditingProduct(null)}
        onSaved={() => {
          setFeedback({ type: 'success', message: 'Annonce modifiée avec succès.' });
          loadSellerData(true);
        }}
      />

      <Modal
        visible={!!confirmDialog}
        transparent
        animationType="fade"
        onRequestClose={() => !confirmLoading && setConfirmDialog(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconCircle}>
              <Trash2 size={24} color={colors.danger} />
            </View>
            <Text style={styles.modalTitle}>{confirmDialog?.title}</Text>
            <Text style={styles.modalSubtitle}>{confirmDialog?.message}</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setConfirmDialog(null)}
                disabled={confirmLoading}
              >
                <Text style={styles.modalCancelText}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, confirmLoading && styles.modalBtnDisabled]}
                disabled={confirmLoading}
                onPress={async () => {
                  if (!confirmDialog) return;
                  setConfirmLoading(true);
                  try {
                    await confirmDialog.onConfirm();
                  } finally {
                    setConfirmLoading(false);
                    setConfirmDialog(null);
                  }
                }}
              >
                <Text style={styles.modalConfirmText}>
                  {confirmLoading ? 'Patientez...' : confirmDialog?.confirmLabel}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  // feedbackBanner et styles associés supprimés — remplacés par <ToastBanner /> hors ScrollView
  tabsContainer: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    marginTop: 16,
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
    flexShrink: 1,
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
  filterRow: {
    gap: 8,
    paddingBottom: 12,
  },
  filterPill: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  filterPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  filterTextActive: {
    color: colors.white,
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
  productCard: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    marginBottom: 10,
    padding: 12,
  },
  productRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  productImage: { backgroundColor: colors.background, borderRadius: 10, height: 64, width: 64 },
  productCopy: { flex: 1, minWidth: 0, gap: 4 },
  productTitle: { color: colors.textPrimary, fontSize: 14, fontWeight: '800' },
  productPrice: { color: colors.primary, fontSize: 13, fontWeight: '800' },
  statusPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusActivePill: { backgroundColor: colors.successLight },
  statusSoldPill: { backgroundColor: colors.primaryLight },
  statusMutedPill: { backgroundColor: '#F1F5F9' },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  statusActiveText: { color: '#047857' },
  statusSoldText: { color: colors.primary },
  statusMutedText: { color: colors.textSecondary },
  productActionsRow: {
    borderTopColor: colors.borderLight,
    borderTopWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 10,
  },
  actionPill: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  actionPillText: { color: colors.textPrimary, fontSize: 12, fontWeight: '700' },
  togglePill: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: 10,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  togglePillText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  lockedPill: {
    alignItems: 'center',
    backgroundColor: colors.warningLight,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  lockedPillText: { color: '#92400e', fontSize: 12, fontWeight: '700' },
  deletePill: {
    alignItems: 'center',
    backgroundColor: colors.dangerLight,
    borderRadius: 10,
    flexDirection: 'row',
    gap: 5,
    marginLeft: 'auto',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  deletePillText: { color: colors.danger, fontSize: 12, fontWeight: '700' },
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
    backgroundColor: colors.primaryLight,
    borderRadius: 16,
    marginTop: 16,
    padding: 16,
  },
  tipTitle: { color: colors.primaryDark, fontSize: 14, fontWeight: '800' },
  tipText: { color: colors.primaryDark, fontSize: 13, lineHeight: 19, marginTop: 5 },
  modalBackdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 22,
    maxWidth: 360,
    paddingHorizontal: 22,
    paddingVertical: 24,
    width: '100%',
  },
  modalIconCircle: {
    alignItems: 'center',
    backgroundColor: colors.dangerLight,
    borderRadius: 28,
    height: 54,
    justifyContent: 'center',
    marginBottom: 14,
    width: 54,
  },
  modalTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 20,
    textAlign: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  modalCancelBtn: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    paddingVertical: 12,
  },
  modalCancelText: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  modalConfirmBtn: {
    alignItems: 'center',
    backgroundColor: colors.danger,
    borderRadius: 12,
    flex: 1,
    paddingVertical: 12,
  },
  modalConfirmText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  modalBtnDisabled: { opacity: 0.6 },
});

export default SellerSpaceScreen;
