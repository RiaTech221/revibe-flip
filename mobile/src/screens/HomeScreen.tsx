/**
 * Écran d'Accueil (HomeScreen) ReVibe FliP Mobile
 * 
 * Écran principal de navigation de l'application :
 *  * - Bannière de mise en avant du Séquestre Garanti ReVibe Shield
 *  * - Raccourcis visuels par catégories de mode (Wax, Bazin, Chaussures, etc.)
 *  * - Grille des dernières pépites publiées avec rafraîchissement au tirage (pull-to-refresh)
 *  * - Accès rapide à la publication d'une annonce via bouton flottant
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  RefreshControl,
} from 'react-native';
import { Product, Category } from '../types';
import { colors } from '../theme/colors';
import { Header } from '../components/common/Header';
import { ProductCard } from '../components/common/ProductCard';
import { EscrowBadge } from '../components/common/EscrowBadge';
import { AnnouncementBanner } from '../components/common/AnnouncementBanner';
import { Sparkles } from 'lucide-react-native';
import { productService } from '../services';
import { getCategoryIcon } from '../utils/categoryIcons';

export const HomeScreen = ({ navigation }: any) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = async () => {
    try {
      const [fetchedProducts, fetchedCategories] = await Promise.all([
        productService.getProducts({ limit: 12, sortBy: 'createdAt', sortDir: 'desc' }),
        productService.getCategories(),
      ]);
      setProducts(fetchedProducts);
      setCategories(fetchedCategories);
    } catch (err) {
      console.warn('Error loading mobile home', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        showLogo
        showSearch
        onSearchPress={() => navigation.navigate('Catalogue')}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Annonce admin si active, sinon hero Séquestre */}
        <AnnouncementBanner navigation={navigation}>
          <View style={styles.heroBanner}>
            <View style={styles.heroBadge}>
              <Sparkles size={14} color={colors.primary} />
              <Text style={styles.heroBadgeText}>100% Sécurisé Wave & Orange Money</Text>
            </View>
            <Text style={styles.heroTitle}>Achetez & Vendez de la Seconde Main en toute confiance</Text>
            <Text style={styles.heroSubtitle}>
              Vos fonds sont conservés par ReVibe FliP jusqu'à la confirmation de réception.
            </Text>
            <EscrowBadge style={{ marginTop: 12 }} />
          </View>
        </AnnouncementBanner>

        {/* Categories Carousel */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Catégories populaires</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Categories')}>
            <Text style={styles.seeAll}>Tout voir</Text>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryList}>
          {categories.map((cat) => {
            const CategoryIcon = getCategoryIcon(cat.icon);
            return (
              <TouchableOpacity
                key={cat.id}
                style={styles.categoryCard}
                onPress={() => navigation.navigate('Catalogue', { categoryId: cat.id })}
              >
                <View style={styles.categoryIconCircle}>
                  <CategoryIcon size={22} color={colors.primary} />
                </View>
                <Text style={styles.categoryName} numberOfLines={2}>
                  {cat.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Feed Section */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Nouveautés récentes</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Catalogue')}>
            <Text style={styles.seeAll}>Voir le feed</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={colors.primary} style={{ marginVertical: 32 }} />
        ) : (
          <View style={styles.grid}>
            {Array.from({ length: Math.ceil(products.length / 2) }, (_, rowIndex) => {
              const rowProducts = products.slice(rowIndex * 2, rowIndex * 2 + 2);

              return (
                <View key={`product-row-${rowIndex}`} style={styles.gridRow}>
                  {rowProducts.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      onPress={() => navigation.navigate('ProductDetail', { productId: p.id })}
                    />
                  ))}
                  {rowProducts.length === 1 ? <View style={styles.emptyGridCell} /> : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  heroBanner: {
    backgroundColor: colors.primaryLight,
    margin: 16,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  heroBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.textPrimary,
    lineHeight: 26,
  },
  heroSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 6,
    lineHeight: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 18,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  seeAll: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
  },
  categoryList: {
    paddingHorizontal: 16,
    gap: 12,
    paddingVertical: 4,
    marginBottom: 8,
  },
  categoryCard: {
    alignItems: 'center',
    width: 76,
  },
  categoryIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  categoryName: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textPrimary,
    textAlign: 'center',
    lineHeight: 14,
  },
  grid: {
    paddingHorizontal: 10,
    paddingBottom: 80,
  },
  gridRow: {
    flexDirection: 'row',
  },
  emptyGridCell: {
    flex: 1,
    margin: 6,
  },
});

export default HomeScreen;
