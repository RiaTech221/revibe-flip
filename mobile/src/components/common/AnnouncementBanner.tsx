/**
 * Bandeau d'Annonces Global ReVibe FliP Mobile
 *
 * Reproduit la bannière web (AnnouncementBanner) :
 *  * - Alerte promotionnelle / information générale depuis /api/content/announcement
 *  * - Fermeture pour la session (équivalent du sessionStorage web)
 *  * - Lien optionnel : URL externe via Linking ou route interne connue
 */

import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { Sparkles, X, ArrowRight } from 'lucide-react-native';
import api from '../../api';
import { AnnouncementBanner as Announcement } from '../../types';

/** Correspondance chemins web -> écrans React Navigation */
const INTERNAL_ROUTE_MAP: Record<string, string> = {
  '/': 'Accueil',
  '/catalog': 'Catalogue',
  '/categories': 'Categories',
  '/sell': 'Vendre',
  '/messages': 'Messages',
  '/profile': 'Profil',
};

interface AnnouncementBannerProps {
  navigation?: any;
}

export const AnnouncementBanner: React.FC<AnnouncementBannerProps> = ({ navigation }) => {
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
    return null;
  }

  const handleLinkPress = () => {
    const link = banner?.link;
    if (!link) return;
    if (link.startsWith('http://') || link.startsWith('https://')) {
      Linking.openURL(link).catch(() => {});
      return;
    }
    const screen = INTERNAL_ROUTE_MAP[link];
    if (screen && navigation) {
      navigation.navigate(screen);
    }
  };

  return (
    <View style={styles.container}>
      <Sparkles size={13} color="#fcd34d" style={styles.icon} />
      <Text style={styles.message} numberOfLines={2}>
        {banner.message}
      </Text>
      {banner.link ? (
        <TouchableOpacity onPress={handleLinkPress} style={styles.linkButton} activeOpacity={0.7}>
          <Text style={styles.linkText}>En savoir plus</Text>
          <ArrowRight size={11} color="#fcd34d" />
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity
        onPress={() => setDismissed(true)}
        style={styles.closeButton}
        accessibilityLabel="Fermer le bandeau"
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <X size={13} color="#c4b5fd" />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#2e1065', // purple-950, dégradé web simplifié en uni
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#4c1d95',
  },
  icon: {
    flexShrink: 0,
  },
  message: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: '#ede9fe',
    lineHeight: 15,
  },
  linkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 0,
  },
  linkText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#fcd34d',
    textDecorationLine: 'underline',
  },
  closeButton: {
    padding: 4,
    borderRadius: 10,
    flexShrink: 0,
  },
});
