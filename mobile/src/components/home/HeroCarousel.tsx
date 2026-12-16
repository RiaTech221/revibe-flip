/**
 * Carrousel Hero Home Mobile ReVibe FliP
 *
 * Reproduit le HomeHeroCarousel web :
 *  * - 5 slides promotionnelles (fêtes, wax, sneakers, Ngaye, <10 000 FCFA)
 *  * - Mini-cartes produits réelles issues de l'API (2 par slide)
 *  * - Défilement horizontal natif + indicateurs dots + rotation auto 6s
 *  * - CTA vers l'onglet Catalogue filtré (categoryId)
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  type ScrollViewInstance,
} from 'react-native';
import { ChevronRight, Sparkles } from 'lucide-react-native';
import { Product } from '../../types';
import { colors } from '../../theme/colors';
import { ImageWithFallback } from '../common/ImageWithFallback';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_HEIGHT = 250;

interface HeroSlideItem {
  title: string;
  price: string;
  image?: string | null;
  productId: number;
}

interface HeroSlide {
  id: number;
  tag: string;
  title: string;
  subtitle: string;
  buttonText: string;
  bgColor: string;
  categoryId?: number;
  maxPrice?: number;
  items: HeroSlideItem[];
}

interface HeroCarouselProps {
  products: Product[];
  navigation: any;
}

const formatSlidePrice = (amount: number) =>
  new Intl.NumberFormat('fr-FR').format(amount) + ' FCFA';

const buildSlideItems = (products: Product[], predicate: (p: Product) => boolean): HeroSlideItem[] => {
  const matched = products.filter(predicate);
  const source = matched.length > 0 ? matched : products;
  return source.slice(0, 2).map((p) => ({
    title: p.title,
    price: formatSlidePrice(p.price),
    image: p.primaryImage || (p.images && p.images.length > 0 ? p.images[0] : null),
    productId: p.id,
  }));
};

export const HeroCarousel: React.FC<HeroCarouselProps> = ({ products, navigation }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const activeIndexRef = useRef(0);
  const isDragging = useRef(false);

  const slides: HeroSlide[] = [
    {
      id: 1,
      tag: 'FÊTES & SOIRÉES DAKAR',
      title: 'FÊTES DE FIN D’ANNÉE',
      subtitle: 'MODE SÉNÉGALAISE FESTIVE & LOOKS COCOONING',
      buttonText: 'Achetez maintenant',
      bgColor: '#4c0519',
      categoryId: 3,
      items: buildSlideItems(products, (p) => p.categoryId === 3),
    },
    {
      id: 2,
      tag: 'SÉLECTION SPÉCIALE DAKAR',
      title: 'ROBES & WAX TENDANCE',
      subtitle: 'JUSQU’À -70% PAR RAPPORT AU NEUF',
      buttonText: 'Découvrir la sélection',
      bgColor: '#4c1d95',
      categoryId: 1,
      items: buildSlideItems(products, (p) => p.categoryId === 1),
    },
    {
      id: 3,
      tag: 'STREETWEAR SÉNÉGAL',
      title: 'SNEAKERS & CASUAL HOMME',
      subtitle: 'AUTHENTIQUES & VÉRIFIÉES AVANT EXPÉDITION',
      buttonText: 'Voir les sneakers',
      bgColor: '#064e3b',
      categoryId: 4,
      items: buildSlideItems(products, (p) => p.categoryId === 4 || p.categoryId === 2),
    },
    {
      id: 4,
      tag: 'ARTISANAT LOCAL SÉNÉGALAIS',
      title: 'MAROQUINERIE DE NGAYE',
      subtitle: 'SACS & ACCESSOIRES EN CUIR VÉRITABLE',
      buttonText: 'Soutenir les artisans',
      bgColor: '#78350f',
      categoryId: 5,
      items: buildSlideItems(products, (p) => p.categoryId === 5),
    },
    {
      id: 5,
      tag: 'BONS PLANS DAKAR',
      title: 'PÉPITES À MOINS DE 10 000 FCFA',
      subtitle: 'RENOUVELEZ VOTRE GARDE-ROBE À PETIT PRIX',
      buttonText: 'Voir les pépites',
      bgColor: '#1e3a8a',
      maxPrice: 10000,
      items: buildSlideItems(products, (p) => p.price <= 10000),
    },
  ];

  // Rotation automatique toutes les 6s (en pause pendant le geste utilisateur)
  useEffect(() => {
    const timer = setInterval(() => {
      if (isDragging.current) return;
      const next = (activeIndexRef.current + 1) % slides.length;
      activeIndexRef.current = next;
      setActiveIndex(next);
      scrollRef.current?.scrollTo({ x: next * SCREEN_WIDTH, animated: true });
    }, 6000);
    return () => clearInterval(timer);
  }, [slides.length]);

  const handleMomentumEnd = (e: any) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
    activeIndexRef.current = idx;
    setActiveIndex(idx);
  };

  const handleCta = (slide: HeroSlide) => {
    if (slide.categoryId) {
      navigation.navigate('Catalogue', { categoryId: slide.categoryId });
    } else {
      navigation.navigate('Catalogue');
    }
  };

  return (
    <View style={styles.container}>
      <View>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleMomentumEnd}
        onScrollBeginDrag={() => { isDragging.current = true; }}
        onScrollEndDrag={() => { isDragging.current = false; }}
        decelerationRate="fast"
      >
        {slides.map((slide) => (
          <View key={slide.id} style={styles.slidePage}>
            <View style={[styles.card, { backgroundColor: slide.bgColor }]}>
            {/* Halo décoratif */}
            <View style={styles.halo} />

            <View style={styles.content}>
              {/* Texte + CTA */}
              <View style={styles.textBlock}>
                <View style={styles.tagPill}>
                  <Sparkles size={10} color="#ffffff" />
                  <Text style={styles.tagText} numberOfLines={1}>{slide.tag}</Text>
                </View>
                <Text style={styles.title} numberOfLines={2}>{slide.title}</Text>
                <Text style={styles.subtitle} numberOfLines={2}>{slide.subtitle}</Text>
                <TouchableOpacity
                  style={styles.ctaButton}
                  onPress={() => handleCta(slide)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.ctaText}>{slide.buttonText}</Text>
                  <ChevronRight size={13} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>

              {/* Mini-cartes produits */}
              <View style={styles.itemsRow}>
                {slide.items.map((item, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={styles.itemCard}
                    activeOpacity={0.85}
                    onPress={() => navigation.navigate('ProductDetail', { productId: item.productId })}
                  >
                    <View style={styles.itemImageWrap}>
                      <ImageWithFallback
                        uri={item.image}
                        label={item.title}
                        style={styles.itemImage}
                      />
                      <View style={styles.itemPricePill}>
                        <Text style={styles.itemPriceText}>{item.price}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
          </View>
        ))}
      </ScrollView>
      </View>

      {/* Dots */}
      <View style={styles.dotsRow} pointerEvents="none">
        {slides.map((_, idx) => (
          <View
            key={idx}
            style={[styles.dot, idx === activeIndex && styles.dotActive]}
          />
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 12,
    marginBottom: 4,
  },
  slidePage: {
    width: SCREEN_WIDTH,
    alignItems: 'center',
  },
  card: {
    width: SCREEN_WIDTH - 32,
    height: CARD_HEIGHT,
    borderRadius: 16,
    overflow: 'hidden',
  },
  halo: {
    position: 'absolute',
    top: -48,
    right: -48,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 18,
    gap: 12,
  },
  textBlock: {
    flex: 1,
    justifyContent: 'space-between',
    minHeight: CARD_HEIGHT - 36,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
    maxWidth: '100%',
  },
  tagText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#ffffff',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#ffffff',
    lineHeight: 24,
    marginTop: 8,
  },
  subtitle: {
    fontSize: 11,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.9)',
    marginTop: 6,
    lineHeight: 15,
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    marginTop: 12,
  },
  ctaText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  itemsRow: {
    flexDirection: 'row',
    gap: 10,
    flexShrink: 0,
  },
  itemCard: {
    width: 88,
    height: 128,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    padding: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  itemImageWrap: {
    flex: 1,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#f1f5f9',
  },
  itemImage: {
    width: '100%',
    height: '100%',
  },
  itemPricePill: {
    position: 'absolute',
    bottom: 5,
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  itemPriceText: {
    fontSize: 9,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  dotsRow: {
    position: 'absolute',
    bottom: 22,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  dotActive: {
    width: 18,
    backgroundColor: '#ffffff',
  },
});
