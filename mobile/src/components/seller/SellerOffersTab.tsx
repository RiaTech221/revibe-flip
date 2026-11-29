/**
 * Onglet Offres Directes Vendeur Mobile (SellerOffersTab) ReVibe FliP
 *
 * Équivalent mobile de frontend/src/components/seller/SellerOffersTab.tsx :
 * - Affiche la liste des offres négociées avec leur statut, montant et informations acheteur/produit
 * - Toucher une offre (ou le bouton Discussion) ouvre directement la conversation liée
 * - Permet d'annuler une offre en attente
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
  Ban,
  CheckCircle2,
  Clock,
  MessageSquare,
  Tag,
  XCircle,
} from 'lucide-react-native';
import type { ChatOffer } from '../../types';
import { colors, formatPrice } from '../../theme/colors';
import { ImageWithFallback } from '../common/ImageWithFallback';
import {
  getOfferDisplayAmount,
  getOfferRemainingHours,
  getOfferStatusMeta,
  isOfferPending,
} from '../../utils/sellerHelpers';

interface SellerOffersTabProps {
  offers: ChatOffer[];
  loading: boolean;
  onOpenConversation: (offer: ChatOffer) => void;
  onCancelOffer: (offerId: number) => void;
}

export const SellerOffersTab: React.FC<SellerOffersTabProps> = ({
  offers,
  loading,
  onOpenConversation,
  onCancelOffer,
}) => {
  if (loading) {
    return <ActivityIndicator color={colors.primary} style={styles.loader} />;
  }

  if (offers.length === 0) {
    return (
      <View style={styles.emptyCard}>
        <View style={styles.emptyIcon}>
          <Tag size={24} color={colors.primary} />
        </View>
        <Text style={styles.emptyTitle}>Aucune offre directe pour le moment</Text>
        <Text style={styles.emptySubtitle}>
          Lorsque vous négociez un prix avec un acheteur dans la messagerie, vos offres directes apparaîtront ici.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.list}>
      {offers.map((offer) => {
        const statusMeta = getOfferStatusMeta(offer);
        const pending = isOfferPending(offer);
        const agreedAmount = getOfferDisplayAmount(offer);
        const remainingHours = getOfferRemainingHours(offer);
        const totalAmount =
          offer.totalAmount ??
          agreedAmount + (offer.deliveryFee || 0) + (offer.validationFee || 0);

        return (
          <TouchableOpacity
            key={offer.id}
            activeOpacity={0.85}
            onPress={() => onOpenConversation(offer)}
            accessibilityRole="button"
            accessibilityLabel={`Ouvrir la discussion pour ${offer.productTitle || 'cette offre'}`}
            style={styles.card}
          >
            <View style={styles.topSection}>
              <ImageWithFallback
                uri={offer.productImageUrl}
                label={offer.productTitle || 'Article'}
                style={styles.thumbnail}
              />

              <View style={styles.copy}>
                <View style={styles.titleRow}>
                  <Text style={styles.productTitle} numberOfLines={1}>
                    {offer.productTitle || 'Article négocié'}
                  </Text>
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

                <Text style={styles.metaText} numberOfLines={1}>
                  Acheteur :{' '}
                  <Text style={styles.metaStrong}>{offer.buyerName || 'Acheteur ReVibe'}</Text>
                  {offer.initialPrice ? (
                    <>
                      {' · '}
                      <Text style={styles.strikePrice}>{formatPrice(offer.initialPrice)}</Text>
                    </>
                  ) : null}
                </Text>

                <View style={styles.priceRow}>
                  <Text style={styles.offerPriceLabel}>
                    Offre : <Text style={styles.offerPriceValue}>{formatPrice(agreedAmount)}</Text>
                  </Text>
                  <Text style={styles.totalText}>Total : {formatPrice(totalAmount)}</Text>
                </View>
              </View>
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.chatButton}
                onPress={() => onOpenConversation(offer)}
                activeOpacity={0.8}
              >
                <MessageSquare size={14} color={colors.textPrimary} />
                <Text style={styles.chatButtonText}>Discussion</Text>
              </TouchableOpacity>

              {pending && (
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => onCancelOffer(offer.id)}
                  activeOpacity={0.8}
                >
                  <Ban size={14} color="#BE123C" />
                  <Text style={styles.cancelButtonText}>Annuler</Text>
                </TouchableOpacity>
              )}

              {pending && (
                <View style={styles.inlineMeta}>
                  <Clock size={13} color="#B45309" />
                  <Text style={styles.clockText}>{remainingHours}h rest.</Text>
                </View>
              )}

              {(offer.status === 'OFFER_ACCEPTED' || offer.status === 'ACCEPTED') && (
                <View style={styles.inlineMeta}>
                  <CheckCircle2 size={14} color="#047857" />
                  <Text style={styles.acceptedText}>Validée</Text>
                </View>
              )}

              {(offer.status === 'OFFER_DECLINED' ||
                offer.status === 'DECLINED' ||
                offer.status === 'REJECTED') && (
                <View style={styles.inlineMeta}>
                  <XCircle size={14} color="#BE123C" />
                  <Text style={styles.declinedText}>Refusée</Text>
                </View>
              )}
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  loader: { padding: 24 },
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
    gap: 12,
  },
  topSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumbnail: {
    backgroundColor: colors.background,
    borderRadius: 12,
    height: 58,
    width: 58,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  productTitle: {
    color: colors.textPrimary,
    flex: 1,
    fontSize: 14,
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
  metaText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  metaStrong: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  strikePrice: {
    textDecorationLine: 'line-through',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  offerPriceLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  offerPriceValue: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '900',
  },
  totalText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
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
  chatButton: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chatButtonText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  cancelButton: {
    alignItems: 'center',
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  cancelButtonText: {
    color: '#BE123C',
    fontSize: 12,
    fontWeight: '700',
  },
  inlineMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    marginLeft: 'auto',
  },
  clockText: {
    color: '#B45309',
    fontSize: 11,
    fontWeight: '700',
  },
  acceptedText: {
    color: '#047857',
    fontSize: 12,
    fontWeight: '700',
  },
  declinedText: {
    color: '#BE123C',
    fontSize: 12,
    fontWeight: '700',
  },
});

export default SellerOffersTab;
