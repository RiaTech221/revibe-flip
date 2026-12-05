import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { DollarSign, Lock, CheckCircle2, ChevronRight } from 'lucide-react-native';
import type { Order } from '../../types';
import type { SellerTransaction, SellerTransactionSummary } from '../../services/sellerService';
import { colors, formatPrice } from '../../theme/colors';
import { computeSellerSalesSummary } from '../../utils/sellerHelpers';

interface SellerFinancesTabProps {
  summary: SellerTransactionSummary | null;
  transactions: SellerTransaction[];
  orders: Order[];
  onOpenOrderById: (orderId: number) => void;
}

/**
 * Onglet Finances & Gains de l'Espace Vendeur Mobile.
 */
export const SellerFinancesTab: React.FC<SellerFinancesTabProps> = ({
  summary,
  transactions,
  orders,
  onOpenOrderById,
}) => {
  const fallback = computeSellerSalesSummary(orders);
  const available = summary?.availableBalance ?? summary?.totalNetEarnings ?? fallback.totalNetPayout;
  const escrowLocked = summary?.escrowLockedAmount ?? 0;

  return (
    <View style={styles.container}>
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, styles.kpiSuccess]}>
          <View style={styles.kpiHeader}>
            <CheckCircle2 size={16} color={colors.success} />
            <Text style={styles.kpiLabel}>Gains nets</Text>
          </View>
          <Text style={[styles.kpiValue, { color: colors.success }]}>
            {formatPrice(available)}
          </Text>
        </View>

        <View style={[styles.kpiCard, styles.kpiPrimary]}>
          <View style={styles.kpiHeader}>
            <Lock size={16} color={colors.primary} />
            <Text style={styles.kpiLabel}>Sous séquestre</Text>
          </View>
          <Text style={[styles.kpiValue, { color: colors.primary }]}>
            {formatPrice(escrowLocked)}
          </Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Historique financier</Text>

      {transactions.length === 0 ? (
        <View style={styles.emptyCard}>
          <DollarSign size={28} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>Aucune transaction pour le moment</Text>
          <Text style={styles.emptySubtitle}>
            Vos ventes payées et versements apparaîtront ici automatiquement.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {transactions.map((tx) => {
            const net = tx.netAmount ?? tx.amount;
            const clickable = Boolean(tx.orderId);
            return (
              <TouchableOpacity
                key={tx.id}
                disabled={!clickable}
                onPress={() => tx.orderId && onOpenOrderById(tx.orderId)}
                style={styles.txRow}
                activeOpacity={0.75}
              >
                <View style={styles.txInfo}>
                  <Text style={styles.txTitle} numberOfLines={1}>
                    {tx.productTitle || tx.orderNumber || `Transaction #${tx.id}`}
                  </Text>
                  <Text style={styles.txMeta}>
                    {tx.escrowStatus === 'RELEASED_TO_SELLER'
                      ? 'Fonds libérés'
                      : tx.escrowStatus === 'LOCKED'
                      ? 'Séquestre bloqué'
                      : tx.status}
                  </Text>
                </View>
                <View style={styles.txRight}>
                  <Text style={styles.txAmount}>{formatPrice(net)}</Text>
                  {clickable && <ChevronRight size={15} color={colors.textMuted} />}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 12 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    gap: 6,
  },
  kpiSuccess: {
    backgroundColor: colors.successLight,
    borderColor: '#A7F3D0',
  },
  kpiPrimary: {
    backgroundColor: colors.primaryLight,
    borderColor: '#DDD6FE',
  },
  kpiHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  kpiValue: { fontSize: 17, fontWeight: '800' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary, marginTop: 4 },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    gap: 6,
  },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  emptySubtitle: { fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
  list: { gap: 8 },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  txInfo: { flex: 1, minWidth: 0 },
  txTitle: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  txMeta: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  txRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  txAmount: { fontSize: 14, fontWeight: '800', color: colors.success },
});

export default SellerFinancesTab;
