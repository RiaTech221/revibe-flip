/**
 * Onglet Suivi des Ventes & Commandes Vendeur Mobile (SellerOrdersTab) ReVibe FliP
 *
 * Équivalent mobile de frontend/src/components/seller/SellerOrdersTab.tsx :
 * - Résumé des ventes (commandes, séquestre actif, payout net total)
 * - Liste des commandes reçues avec statut, acheteur, payout net vendeur
 * - Actions vendeur : Accepter, Refuser, Colis remis au livreur + accès au détail commande
 */

import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ChevronRight,
  Phone,
  ShoppingBag,
  Truck,
} from 'lucide-react-native';
import type { Order } from '../../types';
import { colors, formatPrice } from '../../theme/colors';
import { ImageWithFallback } from '../common/ImageWithFallback';
import {
  canMarkOrderReadyForPickup,
  computeSellerSalesSummary,
  getSellerOrderStatusMeta,
} from '../../utils/sellerHelpers';

interface SellerOrdersTabProps {
  orders: Order[];
  loading: boolean;
  onAcceptOrder: (orderId: number) => void;
  onRefuseOrder: (orderId: number) => void;
  onMarkReadyForPickup: (orderId: number) => void;
  onOpenOrderDetail: (order: Order) => void;
}

export const SellerOrdersTab: React.FC<SellerOrdersTabProps> = ({
  orders,
  loading,
  onAcceptOrder,
  onRefuseOrder,
  onMarkReadyForPickup,
  onOpenOrderDetail,
}) => {
  if (loading) {
    return <ActivityIndicator color={colors.primary} style={styles.loader} />;
  }

  if (orders.length === 0) {
    return (
      <View style={styles.emptyCard}>
        <View style={styles.emptyIcon}>
          <ShoppingBag size={24} color={colors.primary} />
        </View>
        <Text style={styles.emptyTitle}>Aucune vente ou commande reçue</Text>
        <Text style={styles.emptySubtitle}>
          Dès qu’un acheteur paie un de vos articles sous séquestre, le suivi de la vente apparaîtra ici.
        </Text>
      </View>
    );
  }

  const summary = computeSellerSalesSummary(orders);

  return (
    <View style={styles.container}>
      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Ventes</Text>
          <Text style={styles.summaryValue}>{summary.totalOrders}</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>En cours</Text>
          <Text style={styles.summaryValue}>{summary.activeEscrowCount}</Text>
        </View>
        <View style={[styles.summaryCard, styles.summaryHighlight]}>
          <Text style={styles.summaryLabel}>Payout net</Text>
          <Text style={styles.summaryPayout} numberOfLines={1}>
            {formatPrice(summary.totalNetPayout)}
          </Text>
        </View>
      </View>

      <View style={styles.list}>
        {orders.map((order) => {
          const statusMeta = getSellerOrderStatusMeta(order.status);
          const isPaidEscrow = order.status === 'PAID_ESCROW_LOCKED';
          const showReadyForPickup = canMarkOrderReadyForPickup(order);

          return (
            <TouchableOpacity
              key={order.id}
              activeOpacity={0.85}
              onPress={() => onOpenOrderDetail(order)}
              style={styles.card}
            >
              <View style={styles.topRow}>
                <Text style={styles.orderNumber}>{order.orderNumber}</Text>
                <View
                  style={[
                    styles.statusBadge,
                    {
                      backgroundColor: statusMeta.backgroundColor,
                      borderColor: statusMeta.borderColor,
                    },
                  ]}
                >
                  <Text style={[styles.statusBadgeText, { color: statusMeta.textColor }]}>
                    {statusMeta.label}
                  </Text>
                </View>
              </View>

              <View style={styles.bodyRow}>
                <ImageWithFallback
                  uri={order.productImageUrl || order.product?.primaryImage}
                  label={order.productTitle}
                  style={styles.thumbnail}
                />
                <View style={styles.copy}>
                  <Text style={styles.productTitle} numberOfLines={1}>
                    {order.productTitle}
                  </Text>
                  <Text style={styles.buyerLine} numberOfLines={1}>
                    Client : {order.buyer?.fullName || 'Client ReVibe'}
                  </Text>
                  {order.deliveryPhone ? (
                    <View style={styles.phoneRow}>
                      <Phone size={12} color={colors.primary} />
                      <Text style={styles.phoneText}>{order.deliveryPhone}</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.payoutBlock}>
                  <Text style={styles.payoutLabel}>Payout net</Text>
                  <Text style={styles.payoutAmount}>{formatPrice(order.sellerPayout)}</Text>
                </View>
              </View>

              <View style={styles.actionsRow}>
                {isPaidEscrow && (
                  <>
                    <TouchableOpacity
                      style={styles.acceptButton}
                      onPress={() => onAcceptOrder(order.id)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.acceptButtonText}>Accepter</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.refuseButton}
                      onPress={() => onRefuseOrder(order.id)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.refuseButtonText}>Refuser</Text>
                    </TouchableOpacity>
                  </>
                )}

                {showReadyForPickup && (
                  <TouchableOpacity
                    style={styles.pickupButton}
                    onPress={() => onMarkReadyForPickup(order.id)}
                    activeOpacity={0.8}
                  >
                    <Truck size={13} color={colors.white} />
                    <Text style={styles.pickupButtonText}>Remis au livreur</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.detailsButton}
                  onPress={() => onOpenOrderDetail(order)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.detailsButtonText}>Détails</Text>
                  <ChevronRight size={14} color={colors.primary} />
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  loader: { padding: 24 },
  container: { gap: 12 },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  summaryCard: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  summaryHighlight: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primaryBorder,
    flex: 1.4,
  },
  summaryLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  summaryValue: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    marginTop: 2,
  },
  summaryPayout: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '900',
    marginTop: 4,
  },
  list: { gap: 10 },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  emptyIcon: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: 16,
    height: 48,
    justifyContent: 'center',
    marginBottom: 12,
    width: 48,
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    gap: 10,
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  orderNumber: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '800',
  },
  statusBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  bodyRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  thumbnail: {
    backgroundColor: colors.background,
    borderRadius: 12,
    height: 54,
    width: 54,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  productTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  buyerLine: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  phoneRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    marginTop: 2,
  },
  phoneText: {
    color: colors.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  payoutBlock: {
    alignItems: 'flex-end',
  },
  payoutLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  payoutAmount: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '900',
    marginTop: 2,
  },
  actionsRow: {
    alignItems: 'center',
    borderTopColor: colors.borderLight,
    borderTopWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 10,
  },
  acceptButton: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  acceptButtonText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  refuseButton: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  refuseButtonText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  pickupButton: {
    alignItems: 'center',
    backgroundColor: '#059669',
    borderRadius: 10,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  pickupButtonText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  detailsButton: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: 10,
    flexDirection: 'row',
    gap: 2,
    marginLeft: 'auto',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  detailsButtonText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
});

export default SellerOrdersTab;
