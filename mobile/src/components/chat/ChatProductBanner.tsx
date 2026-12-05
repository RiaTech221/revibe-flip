/**
 * Bandeau Produit Épinglé en Tête de Conversation (ChatProductBanner) ReVibe FliP Mobile
 *
 * Aligné sur le bandeau d'article du Web (ChatHeader.tsx) :
 * - Affiche la photo, le nom et le prix de l'article concerné en tête du fil unique avec le vendeur
 * - Permet d'accéder directement à la fiche produit
 */

import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { ExternalLink } from 'lucide-react-native';
import { colors } from '../../theme/colors';
import { formatImageUrl } from '../../utils/imageUrl';
import { formatProductBannerPrice } from '../../utils/messagingHelpers';

interface ChatProductBannerProps {
  productId?: number;
  title?: string;
  price?: string | number | null;
  imageUrl?: string | null;
  condition?: string | null;
  onPressProduct?: () => void;
}

export const ChatProductBanner: React.FC<ChatProductBannerProps> = ({
  title,
  price,
  imageUrl,
  condition,
  onPressProduct,
}) => {
  if (!title && !imageUrl && (price === undefined || price === null)) {
    return null;
  }

  const resolvedImage = formatImageUrl(imageUrl);
  const displayPrice = formatProductBannerPrice(price);

  return (
    <TouchableOpacity
      activeOpacity={onPressProduct ? 0.8 : 1}
      onPress={onPressProduct}
      disabled={!onPressProduct}
      style={styles.container}
    >
      <Image
        source={resolvedImage ? { uri: resolvedImage } : require('../../../assets/logo.png')}
        style={styles.thumbnail}
        resizeMode="cover"
      />

      <View style={styles.info}>
        <Text style={styles.badge}>ARTICLE CONCERNÉ</Text>
        <Text style={styles.title} numberOfLines={1}>
          {title || 'Article'}
        </Text>
        <View style={styles.metaRow}>
          {displayPrice ? <Text style={styles.price}>{displayPrice}</Text> : null}
          {displayPrice && condition ? <Text style={styles.dot}>•</Text> : null}
          {condition ? (
            <Text style={styles.condition} numberOfLines={1}>
              {condition}
            </Text>
          ) : null}
        </View>
      </View>

      {onPressProduct && (
        <View style={styles.viewChip}>
          <Text style={styles.viewChipText}>Fiche</Text>
          <ExternalLink size={12} color={colors.primary} />
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderBottomWidth: 1,
    borderBottomColor: colors.primaryBorder,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
  },
  thumbnail: {
    width: 50,
    height: 50,
    borderRadius: 10,
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  info: {
    flex: 1,
    minWidth: 0,
  },
  badge: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  price: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.primary,
  },
  dot: {
    fontSize: 11,
    color: colors.textMuted,
  },
  condition: {
    fontSize: 11,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  viewChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  viewChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
});

export default ChatProductBanner;
