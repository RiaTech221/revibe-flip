/**
 * Composant Logo de la Marque ReVibe FliP (Mobile)
 *
 * Recréation vectorielle du logo web (frontend/src/components/Logo.tsx) :
 * badge monogramme « RF » avec anneaux circulaires de seconde main sur dégradé
 * violet → rose, assorti du wordmark « ReVibe FliP ».
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  Stop,
  Rect,
  Path,
  Text as SvgText,
} from 'react-native-svg';
import { colors } from '../../theme/colors';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'light' | 'dark';
  showTagline?: boolean;
}

const BADGE_SIZE = { sm: 22, md: 28, lg: 38 } as const;
const TEXT_SIZE = { sm: 14, md: 17, lg: 23 } as const;
const TAGLINE_SIZE = { sm: 7, md: 8, lg: 10 } as const;

export const Logo: React.FC<LogoProps> = ({
  size = 'md',
  variant = 'light',
  showTagline = false,
}) => {
  const badge = BADGE_SIZE[size];
  const isDarkBg = variant === 'dark';
  const gradientId = `logoGradient-${size}`;

  return (
    <View style={styles.container}>
      <Svg width={badge} height={badge} viewBox="0 0 40 40">
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#7e22ce" />
            <Stop offset="0.55" stopColor="#9333ea" />
            <Stop offset="1" stopColor="#ec4899" />
          </LinearGradient>
        </Defs>
        <Rect x="0.75" y="0.75" width="38.5" height="38.5" rx="11" fill={`url(#${gradientId})`} />
        {/* Boucle circulaire de renouvellement (flèche supérieure) */}
        <Path
          d="M 12 18 C 12 12.5, 17 8, 23 8 C 28.5 8, 32.5 12, 33 16.5"
          stroke="#ffffff"
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M 30.5 11.5 L 33 16.5 L 36.5 14"
          stroke="#ffffff"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Boucle circulaire inverse (flèche inférieure) */}
        <Path
          d="M 28 22 C 28 27.5, 23 32, 17 32 C 11.5 32, 7.5 28, 7 23.5"
          stroke="#ffffff"
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M 9.5 28.5 L 7 23.5 L 3.5 26"
          stroke="#ffffff"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Monogramme central : RF */}
        <SvgText
          x="20"
          y="23.5"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="11"
          fontWeight="900"
          letterSpacing="-0.5"
        >
          RF
        </SvgText>
      </Svg>

      <View style={styles.wordmark}>
        <View style={styles.brandNameRow}>
          <Text
            style={[
              styles.brandName,
              { fontSize: TEXT_SIZE[size] },
              isDarkBg ? styles.brandNameDark : styles.brandNameLight,
            ]}
          >
            ReVibe
            <Text style={styles.brandAccent}>FliP</Text>
          </Text>
          <View style={[styles.brandDot, { width: badge * 0.12, height: badge * 0.12, borderRadius: badge * 0.06 }]} />
        </View>
        {showTagline && (
          <View style={styles.taglineRow}>
            <View style={styles.taglineDot} />
            <Text
              style={[
                styles.tagline,
                { fontSize: TAGLINE_SIZE[size] },
                isDarkBg ? styles.taglineDark : styles.taglineLight,
              ]}
            >
              Seconde Main Sécurisée
            </Text>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wordmark: {
    flexDirection: 'column',
  },
  brandNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  brandDot: {
    backgroundColor: colors.secondary,
  },
  brandName: {
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  brandNameLight: {
    color: colors.text,
  },
  brandNameDark: {
    color: colors.white,
  },
  brandAccent: {
    color: colors.secondary,
  },
  taglineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  taglineDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.secondary,
  },
  tagline: {
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  taglineLight: {
    color: colors.textMuted,
  },
  taglineDark: {
    color: 'rgba(255,255,255,0.6)',
  },
});

export default Logo;
