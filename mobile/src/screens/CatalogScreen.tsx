/**
 * Écran Catalogue et Recherche (CatalogScreen) ReVibe FliP Mobile
 * 
 * Permet d'explorer et rechercher l'ensemble des annonces disponibles :
 *  * - Barre de recherche plein texte avec debounce
 *  * - Filtres horizontaux rapides par catégorie et état du produit
 *  * - Grille responsive à deux colonnes avec infinite scroll et état de chargement
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  FlatList,
  type ScrollViewInstance,
} from 'react-native';
import { Product, Category } from '../types';
import { colors } from '../theme/colors';
import { Header } from '../components/common/Header';
import { SearchBar } from '../components/common/SearchBar';
import { ProductCard } from '../components/common/ProductCard';
import { productService } from '../services';

export const CatalogScreen = ({ route, navigation }: any) => {
  const initialCatId = route.params?.categoryId;
  const initialQuery = route.params?.query || '';

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(initialCatId || null);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [conditionFilter, setConditionFilter] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const filterScrollRef = useRef<ScrollViewInstance | null>(null);
  const pillLayouts = useRef<Record<string, { x: number; width: number }>>({});

  const fetchCatalog = async (queryOverride?: string) => {
    setLoading(true);
    try {
      const effectiveQuery = queryOverride !== undefined ? queryOverride : searchQuery;
      const params: Record<string, any> = { limit: 24 };
      if (selectedCategory) params.categoryId = selectedCategory;
      if (effectiveQuery.trim()) params.query = effectiveQuery.trim();
      if (conditionFilter) params.condition = conditionFilter;

      const [prodList, catList] = await Promise.all([
        productService.getProducts(params),
        categories.length === 0 ? productService.getCategories() : Promise.resolve(categories),
      ]);

      setProducts(prodList);
      if (categories.length === 0) setCategories(catList);
    } catch (err) {
      console.warn('Error fetching catalog', err);
    } finally {
      setLoading(false);
    }
  };

  const routeCategoryId = route.params?.categoryId;
  const routeQuery = route.params?.query;

  // Synchronise les filtres quand on navigue vers cet onglet
  // déjà monté (ex : carrousel hero, rangée catégories, liens d'annonce)
  useEffect(() => {
    if (routeCategoryId !== undefined) {
      setSelectedCategory(routeCategoryId || null);
    }
  }, [routeCategoryId]);

  useEffect(() => {
    if (routeQuery !== undefined) {
      setSearchQuery(routeQuery || '');
      fetchCatalog(routeQuery || '');
    }
  }, [routeQuery]);

  useEffect(() => {
    fetchCatalog();
  }, [selectedCategory, conditionFilter]);

  // Fait défiler la pill de la catégorie sélectionnée dans la zone visible
  useEffect(() => {
    const key = selectedCategory === null ? 'all' : `cat-${selectedCategory}`;
    const layout = pillLayouts.current[key];
    if (layout && filterScrollRef.current) {
      // +16 = paddingHorizontal du contentContainer
      filterScrollRef.current.scrollTo({
        x: Math.max(0, layout.x + 16 - 24),
        animated: true,
      });
    }
  }, [selectedCategory, categories.length]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header title="Explorer le dressing" />

      {/* Search Input Bar */}
      <SearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        onSubmit={fetchCatalog}
        onClear={() => {
          setSearchQuery('');
          fetchCatalog();
        }}
      />

      {/* Category Pills */}
      <View style={styles.filterSection}>
        <ScrollView
          ref={filterScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          <TouchableOpacity
            style={[styles.filterPill, selectedCategory === null && styles.filterPillActive]}
            onPress={() => setSelectedCategory(null)}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              pillLayouts.current['all'] = { x, width };
            }}
          >
            <Text style={[styles.filterText, selectedCategory === null && styles.filterTextActive]}>
              Tous
            </Text>
          </TouchableOpacity>
          {categories.map((c) => {
            const isSelected = selectedCategory === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                style={[styles.filterPill, isSelected && styles.filterPillActive]}
                onPress={() => setSelectedCategory(isSelected ? null : c.id)}
                onLayout={(e) => {
                  const { x, width } = e.nativeEvent.layout;
                  pillLayouts.current[`cat-${c.id}`] = { x, width };
                }}
              >
                <Text style={[styles.filterText, isSelected && styles.filterTextActive]}>
                  {c.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Products Grid */}
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : products.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>Aucun vêtement trouvé</Text>
          <Text style={styles.emptySubtitle}>
            Modifiez vos filtres ou effectuez une autre recherche.
          </Text>
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => item.id.toString()}
          numColumns={2}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              onPress={() => navigation.navigate('ProductDetail', { productId: item.id })}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  filterSection: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  filterScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  filterTextActive: {
    color: '#ffffff',
  },
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  listContent: {
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 40,
  },
});

export default CatalogScreen;
