/**
 * Carte d'Offre Directe Négociée ReVibe FliP Mobile
 *
 * Alignée sur le modèle backend/web : le VENDEUR propose un prix (OFFER_SENT),
 * l'ACHETEUR accepte ou refuse, puis paie sous séquestre une fois OFFER_ACCEPTED
 * (le backend a alors créé la commande AWAITING_PAYMENT, orderId disponible).
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Tag, Check, X, ShieldCheck, Truck, Handshake } from 'lucide-react-native';
import { ChatOffer } from '../../types';
import { colors, formatPrice } from '../../theme/colors';

interface ChatOfferCardProps {
  offer: ChatOffer;
  isSeller: boolean;
  onAccept: (offer: ChatOffer) => void;
  onDecline: (offerId: number) => void;
  onCancel: (offerId: number) => void;
  onPay: (offer: ChatOffer) => void;
}

export const ChatOfferCard: React.FC<ChatOfferCardProps> = ({
  offer,
  isSeller,
  onAccept,
  onDecline,
  onCancel,
  onPay,
}) => {
  const isSent = offer.status === 'OFFER_SENT' && !offer.isExpired;
  const isAccepted = offer.status === 'OFFER_ACCEPTED';
  const isDeclined = offer.status === 'OFFER_DECLINED';
  const isClosed =
    offer.isExpired ||
    offer.status === 'OFFER_EXPIRED' ||
    offer.status === 'OFFER_CANCELLED';

  const badgeStyle = isSent
    ? styles.badgeWarning
    : isAccepted
      ? styles.badgeSuccess
      : isDeclined || isClosed
        ? styles.badgeDanger
        : styles.badgeNeutral;
  const badgeTextStyle = isSent
    ? styles.badgeWarningText
    : isAccepted
      ? styles.badgeSuccessText
      : isDeclined || isClosed
        ? styles.badgeDangerText
        : styles.badgeNeutralText;
  const badgeLabel = isSent
    ? 'En attente de l’acheteur'
    : isAccepted
      ? 'Offre acceptée'
      : isDeclined
        ? 'Offre refusée'
        : isClosed
          ? 'Offre expirée'
          : 'Offre';

  const totalToPay = offer.totalAmount ?? offer.agreedPrice;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Tag size={18} color={colors.primary} />
          <View>
            <Text style={styles.title}>Offre directe du vendeur</Text>
            <Text style={styles.subtitle}>Valable 24h • Paiement sécurisé sous séquestre</Text>
          </View>
        </View>
        <View style={[styles.badge, badgeStyle]}>
          <Text style={[styles.badgeText, badgeTextStyle]}>{badgeLabel}</Text>
        </View>
      </View>

      {/* Décomposition financière */}
      <View style={styles.breakdown}>
        <View style={styles.breakdownRow}>
          <Text style={styles.breakdownLabel}>Prix négocié de l'article :</Text>
          <Text style={styles.breakdownValue}>{formatPrice(offer.agreedPrice)}</Text>
        </View>
        <View style={styles.breakdownRow}>
          <Text style={styles.breakdownLabel}>Protection Séquestre ReVibe (1%) :</Text>
          <Text style={[styles.breakdownValue, { color: colors.primary }]}>
            + {formatPrice(offer.validationFee)}
          </Text>
        </View>
        <View style={styles.breakdownRow}>
          <View style={styles.deliveryLabelRow}>
            {offer.deliveryMode === 'HOME_DELIVERY' ? (
              <Truck size={13} color={colors.textSecondary} />
            ) : (
              <Handshake size={13} color={colors.textSecondary} />
            )}
            <Text style={styles.breakdownLabel}>
              Livraison ({offer.deliveryMode === 'HOME_DELIVERY' ? 'À domicile' : 'Main propre'}) :
            </Text>
          </View>
          <Text style={styles.breakdownValue}>
            {offer.deliveryFee > 0 ? `+ ${formatPrice(offer.deliveryFee)}` : 'Gratuit'}
          </Text>
        </View>
        <View style={styles.breakdownTotalRow}>
          <Text style={styles.breakdownTotalLabel}>Total à payer sous séquestre :</Text>
          <Text style={styles.breakdownTotalValue}>{formatPrice(totalToPay)}</Text>
        </View>
      </View>

      {/* Actions selon le rôle */}
      {isSent && !isSeller && (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.btn, styles.rejectBtn]}
            onPress={() => onDecline(offer.id)}
          >
            <X size={16} color={colors.danger} />
            <Text style={styles.rejectBtnText}>Refuser</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.btn, styles.acceptBtn]}
            onPress={() => onAccept(offer)}
          >
            <Check size={16} color="#ffffff" />
            <Text style={styles.acceptBtnText}>Accepter l'offre</Text>
          </TouchableOpacity>
        </View>
      )}

      {isSent && isSeller && (
        <TouchableOpacity style={styles.cancelLink} onPress={() => onCancel(offer.id)}>
          <Text style={styles.cancelLinkText}>Annuler cette offre</Text>
        </TouchableOpacity>
      )}

      {isAccepted && !isSeller && (
        <TouchableOpacity style={styles.payEscrowBtn} onPress={() => onPay(offer)}>
          <ShieldCheck size={18} color="#ffffff" />
          <Text style={styles.payEscrowBtnText}>
            Finaliser et payer {formatPrice(totalToPay)} sous séquestre
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  subtitle: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 1,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    flexShrink: 0,
  },
  badgeWarning: {
    backgroundColor: '#FEF3C7',
  },
  badgeSuccess: {
    backgroundColor: '#D1FAE5',
  },
  badgeDanger: {
    backgroundColor: '#FEE2E2',
  },
  badgeNeutral: {
    backgroundColor: colors.background,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  badgeWarningText: {
    color: '#D97706',
  },
  badgeSuccessText: {
    color: colors.success,
  },
  badgeDangerText: {
    color: colors.danger,
  },
  badgeNeutralText: {
    color: colors.textSecondary,
  },
  breakdown: {
    backgroundColor: colors.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 8,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  deliveryLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  breakdownLabel: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  breakdownValue: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  breakdownTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    gap: 8,
  },
  breakdownTotalLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  breakdownTotalValue: {
    fontSize: 15,
    fontWeight: '900',
    color: colors.primary,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    gap: 6,
  },
  rejectBtn: {
    backgroundColor: '#FEE2E2',
  },
  rejectBtnText: {
    color: colors.danger,
    fontWeight: '700',
    fontSize: 13,
  },
  acceptBtn: {
    backgroundColor: colors.primary,
  },
  acceptBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  cancelLink: {
    alignItems: 'flex-end',
    marginTop: 10,
  },
  cancelLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.danger,
  },
  payEscrowBtn: {
    backgroundColor: colors.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 12,
    gap: 8,
    marginTop: 12,
  },
  payEscrowBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
  },
});

export default ChatOfferCard;
