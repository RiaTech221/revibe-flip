/**
 * Bandeau d'Annonces Global ReVibe FliP Mobile
 *
 * Reproduit la bannière web (AnnouncementBanner) en version hero :
 *  * - Message depuis /api/content/announcement affiché en grande carte
 *  * - Remplace le hero d'accueil quand une annonce est active (children = fallback)
 *  * - Fermeture pour la session (équivalent du sessionStorage web)
 *  * - Lien optionnel : URL externe via Linking ou route interne connue
 */

import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { Sparkles, X, ArrowRight } from 'lucide-react-native';
import api from '../../api';
import { AnnouncementBanner as Announcement } from '../../types';
import { colors } from '../../theme/colors';

/** Correspondance chemins web -> écrans React Navigation */
const STATIC_ROUTE_MAP: Record<string, string> = {
  '/': 'Accueil',
  '/catalog': 'Catalogue',
  '/categories': 'Categories',
  '/sell': 'Vendre',
  '/messages': 'Messages',
  '/profile': 'Profil',
};

/** Parse un lien web (/catalog?categoryId=3, /product/12…) en navigation React Navigation */
const resolveInternalLink = (link: string): { screen: string; params?: any } | null => {
  const [path, queryStr] = link.split('?');
  const params: Record<string, any> = {};
  if (queryStr) {
    queryStr.split('&').forEach((pair) => {
      const [key, value = ''] = pair.split('=');
      if (!key) return;
      const decoded = decodeURIComponent(value.replace(/\+/g, ' '));
      const num = Number(decoded);
      params[decodeURIComponent(key)] = decoded !== '' && Number.isFinite(num) ? num : decoded;
    });
  }

  const productMatch = path.match(/^\/product\/(\d+)/);
  if (productMatch) {
    return { screen: 'ProductDetail', params: { productId: Number(productMatch[1]) } };
  }

  const screen = STATIC_ROUTE_MAP[path];
  if (screen) {
    return { screen, params: Object.keys(params).length > 0 ? params : undefined };
  }
  return null;
};

interface AnnouncementBannerProps {
  navigation?: any;
  /** Contenu affiché quand aucune annonce n'est active (ex : hero d'accueil) */
  children?: React.ReactNode;
}

export const AnnouncementBanner: React.FC<AnnouncementBannerProps> = ({ navigation, children }) => {
  const [banner, setBanner] = useState<Announcement | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    api
      .get('/content/announcement')
      .then((res) => {
        const data = res.data?.data;
        if (data && data.isCurrentlyActive) {
          setBanner(data);
        }
      })
      .catch((err) => {
        console.warn('Bandeau annonce indisponible:', err?.message);
      });
  }, []);

  if (!banner || !banner.isCurrentlyActive || dismissed) {
    return <>{children}</>;
  }

  const handleLinkPress = () => {
    const link = banner?.link;
    if (!link) return;
    if (link.startsWith('http://') || link.startsWith('https://')) {
      Linking.openURL(link).catch(() => {});
      return;
    }
    const resolved = resolveInternalLink(link);
    if (resolved && navigation) {
      navigation.navigate(resolved.screen, resolved.params);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.badgeRow}>
        <View style={styles.badge}>
          <Sparkles size={13} color={colors.primary} />
          <Text style={styles.badgeText}>Annonce</Text>
        </View>
        <TouchableOpacity
          onPress={() => setDismissed(true)}
          style={styles.closeButton}
          accessibilityLabel="Fermer le bandeau"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <X size={16} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      <Text style={styles.message}>{banner.message}</Text>

      {banner.link ? (
        <TouchableOpacity onPress={handleLinkPress} style={styles.linkButton} activeOpacity={0.8}>
          <Text style={styles.linkText}>En savoir plus</Text>
          <ArrowRight size={14} color="#ffffff" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.primaryLight,
    margin: 16,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  closeButton: {
    padding: 4,
    borderRadius: 12,
  },
  message: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
    lineHeight: 24,
  },
  linkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 14,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
});
