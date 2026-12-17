/**
 * Écran Catalogue et Recherche (CatalogScreen) ReVibe FliP Mobile
 *
 * Permet d'explorer et rechercher l'ensemble des annonces disponibles :
 *  * - Barre de recherche plein texte
 *  * - Pills rapides (sous 10 000 FCFA, Dakar, comme neuf) — comme le web
 *  * - Bouton « Filtres » -> bottom-sheet (prix, état, taille, couleur,
 *    matière, ville, sous-rayons, tri) — miroir de CatalogFilterSidebar
 *  * - Chips de filtres actifs + réinitialisation
 *  * - Catégorie sélectionnable dans le bottom-sheet + grille deux colonnes
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  FlatList,
  Modal,
  Pressable,
} from 'react-native';
import { Check, ChevronDown, Filter, MapPin, Sparkles, X, Zap } from 'lucide-react-native';
import { Product, Category } from '../types';
import { colors } from '../theme/colors';
import { Header } from '../components/common/Header';
import { SearchBar } from '../components/common/SearchBar';
import { ProductCard } from '../components/common/ProductCard';
import { CatalogFilterSheet } from '../components/catalog/CatalogFilterSheet';
import { productService } from '../services';
import {
  CatalogFilters,
  EMPTY_CATALOG_FILTERS,
  SORT_OPTIONS,
  applyClientFilters,
  countActiveFilters,
  toSearchParams,
} from '../utils/catalogFilters';

interface ActiveChip {
  key: string;
  label: string;
  onRemove: () => void;
}

export const CatalogScreen = ({ route, navigation }: any) => {
  const initialCatId = route.params?.categoryId;
  const initialQuery = route.params?.query || '';

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(initialCatId || null);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [filters, setFilters] = useState<CatalogFilters>(EMPTY_CATALOG_FILTERS);
  const [filterSheetVisible, setFilterSheetVisible] = useState(false);
  const [sortModalVisible, setSortModalVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const requestSeq = useRef(0);

  const patchFilters = useCallback((patch: Partial<CatalogFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const fetchCatalog = useCallback(
    async (queryOverride?: string) => {
      // Garde-fou anti-scintillement : seule la dernière requête applique ses résultats
      const seq = ++requestSeq.current;
      setLoading(true);
      try {
        const effectiveQuery = queryOverride !== undefined ? queryOverride : searchQuery;
        const params: Record<string, any> = toSearchParams(filters);
        if (selectedCategory) params.categoryId = selectedCategory;
        if (effectiveQuery.trim()) params.query = effectiveQuery.trim();

        const [prodList, catList] = await Promise.all([
          productService.getProducts(params),
          categories.length === 0 ? productService.getCategories() : Promise.resolve(categories),
        ]);

        if (seq !== requestSeq.current) return;
        setProducts(applyClientFilters(prodList, filters));
        if (categories.length === 0) setCategories(catList);
      } catch (err) {
        if (seq === requestSeq.current) console.warn('Error fetching catalog', err);
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    [searchQuery, filters, selectedCategory, categories.length]
  );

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
  }, [selectedCategory, filters]);

  const activeFilterCount = countActiveFilters(filters);

  const clearAllFilters = () => {
    setFilters(EMPTY_CATALOG_FILTERS);
    setSelectedCategory(null);
  };

  const chips: ActiveChip[] = [];
  if (selectedCategory) {
    const cat = categories.find((c) => c.id === selectedCategory);
    chips.push({
      key: 'category',
      label: cat ? cat.name : `Catégorie #${selectedCategory}`,
      onRemove: () => {
        setSelectedCategory(null);
        patchFilters({ subcategory: '' });
      },
    });
  }
  if (filters.subcategory) {
    chips.push({
      key: 'subcategory',
      label: `Sous-rayon : ${filters.subcategory}`,
      onRemove: () => patchFilters({ subcategory: '' }),
    });
  }
  if (filters.minPrice || filters.maxPrice) {
    chips.push({
      key: 'price',
      label: `Prix : ${filters.minPrice || '0'} - ${filters.maxPrice || '∞'} FCFA`,
      onRemove: () => patchFilters({ minPrice: '', maxPrice: '', under10k: false }),
    });
  }
  if (filters.topCondition) {
    chips.push({
      key: 'topCondition',
      label: 'Comme neuf & Neuf',
      onRemove: () => patchFilters({ topCondition: false }),
    });
  } else if (filters.condition) {
    chips.push({
      key: 'condition',
      label: `État : ${filters.condition}`,
      onRemove: () => patchFilters({ condition: '' }),
    });
  }
  if (filters.size) {
    chips.push({
      key: 'size',
      label: `Taille : ${filters.size}`,
      onRemove: () => patchFilters({ size: '' }),
    });
  }
  if (filters.color) {
    chips.push({
      key: 'color',
      label: `Couleur : ${filters.color}`,
      onRemove: () => patchFilters({ color: '' }),
    });
  }
  if (filters.fabric) {
    chips.push({
      key: 'fabric',
      label: `Matière : ${filters.fabric}`,
      onRemove: () => patchFilters({ fabric: '' }),
    });
  }
  if (filters.dakarOnly) {
    chips.push({
      key: 'dakar',
      label: 'Dakar uniquement',
      onRemove: () => patchFilters({ dakarOnly: false }),
    });
  } else if (filters.city) {
    chips.push({
      key: 'city',
      label: `Ville : ${filters.city}`,
      onRemove: () => patchFilters({ city: '' }),
    });
  }
  if (filters.under10k) {
    chips.push({
      key: 'under10k',
      label: '< 10 000 FCFA',
      onRemove: () => patchFilters({ under10k: false }),
    });
  }

  const quickPill = (
    key: string,
    active: boolean,
    onPress: () => void,
    icon: React.ReactNode,
    label: string
  ) => (
    <TouchableOpacity
      key={key}
      onPress={onPress}
      style={[styles.quickPill, active && styles.quickPillActive]}
      activeOpacity={0.8}
    >
      {icon}
      <Text
        style={[styles.quickPillText, active && styles.quickPillTextActive]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );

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

      {/* SortBar — miroir du web mobile : titre + compteur, Filtres + Trier par */}
      <View style={styles.sortBar}>
        <View style={styles.sortBarTitleRow}>
          <Text style={styles.catalogTitle}>Catalogue ReVibe FliP</Text>
          <Text style={styles.countBadge}>
            {loading ? '…' : `${products.length} articles`}
          </Text>
        </View>
        <View style={styles.sortBarActions}>
          <TouchableOpacity
            onPress={() => setFilterSheetVisible(true)}
            style={[styles.filterButton, activeFilterCount > 0 && styles.filterButtonActive]}
            activeOpacity={0.85}
          >
            <Filter size={14} color={activeFilterCount > 0 ? '#ffffff' : colors.primary} />
            <Text
              style={[
                styles.filterButtonText,
                activeFilterCount > 0 && styles.filterButtonTextActive,
              ]}
            >
              Filtres
            </Text>
            {activeFilterCount > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
              </View>
            )}
          </TouchableOpacity>

          <View style={styles.sortSelectWrap}>
            <Text style={styles.sortLabel}>Trier par :</Text>
            <TouchableOpacity
              onPress={() => setSortModalVisible(true)}
              style={styles.sortSelect}
              activeOpacity={0.8}
            >
              <Text style={styles.sortSelectText} numberOfLines={1}>
                {SORT_OPTIONS.find(
                  (o) => o.value === `${filters.sortBy}-${filters.sortDir}`
                )?.label || 'Plus récents'}
              </Text>
              <ChevronDown size={13} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Pills rapides (CatalogQuickPills web) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quickFiltersRow}
      >
        {quickPill(
          'under10k',
          filters.under10k,
          () => patchFilters({ under10k: !filters.under10k, maxPrice: '' }),
          <Zap size={13} color={filters.under10k ? '#fbbf24' : '#f59e0b'} />,
          'Moins de 10 000 FCFA'
        )}
        {quickPill(
          'dakar',
          filters.dakarOnly,
          () => patchFilters({ dakarOnly: !filters.dakarOnly, city: '' }),
          <MapPin size={13} color={filters.dakarOnly ? '#fda4af' : '#f43f5e'} />,
          'Dakar uniquement'
        )}
        {quickPill(
          'topCondition',
          filters.topCondition,
          () =>
            patchFilters({
              topCondition: !filters.topCondition,
              condition: filters.topCondition ? filters.condition : '',
            }),
          <Sparkles size={13} color={filters.topCondition ? '#c4b5fd' : '#9333ea'} />,
          'Comme neuf & Neuf'
        )}
      </ScrollView>

      {/* Chips de filtres actifs */}
      {chips.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.activeChipsRow}
        >
          {chips.map((chip) => (
            <TouchableOpacity
              key={chip.key}
              style={styles.activeChip}
              onPress={chip.onRemove}
              activeOpacity={0.8}
            >
              <Text style={styles.activeChipText} numberOfLines={1}>
                {chip.label}
              </Text>
              <X size={12} color={colors.primary} />
            </TouchableOpacity>
          ))}
          <TouchableOpacity onPress={clearAllFilters} style={styles.resetAllBtn} activeOpacity={0.8}>
            <Text style={styles.resetAllText}>Tout effacer</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* Products Grid */}
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : products.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>Aucun vêtement trouvé</Text>
          <Text style={styles.emptySubtitle}>
            Modifiez vos filtres ou effectuez une autre recherche.
          </Text>
          {chips.length > 0 && (
            <TouchableOpacity onPress={clearAllFilters} style={styles.emptyResetBtn}>
              <Text style={styles.emptyResetText}>Réinitialiser les filtres</Text>
            </TouchableOpacity>
          )}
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

      {/* Bottom-sheet filtres */}
      <CatalogFilterSheet
        visible={filterSheetVisible}
        onClose={() => setFilterSheetVisible(false)}
        filters={filters}
        onChange={patchFilters}
        onReset={() => {
          setFilters(EMPTY_CATALOG_FILTERS);
          setSelectedCategory(null);
        }}
        categories={categories}
        selectedCategoryId={selectedCategory}
        onSelectCategory={(id) => {
          setSelectedCategory(id);
          if (id !== selectedCategory) patchFilters({ subcategory: '' });
        }}
      />

      {/* Sélecteur de tri (miroir du <select> web) */}
      <Modal
        visible={sortModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSortModalVisible(false)}
      >
        <Pressable
          style={styles.sortModalOverlay}
          onPress={() => setSortModalVisible(false)}
        >
          <View style={styles.sortModalCard}>
            {SORT_OPTIONS.map((opt) => {
              const [sb, sd] = opt.value.split('-');
              const active = filters.sortBy === sb && filters.sortDir === sd;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={styles.sortOption}
                  activeOpacity={0.7}
                  onPress={() => {
                    patchFilters({ sortBy: sb, sortDir: sd as 'asc' | 'desc' });
                    setSortModalVisible(false);
                  }}
                >
                  <Text
                    style={[styles.sortOptionText, active && styles.sortOptionTextActive]}
                  >
                    {opt.label}
                  </Text>
                  {active && <Check size={16} color={colors.primary} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  sortBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sortBarTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catalogTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  countBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    backgroundColor: colors.surfaceSubtle,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
  },
  sortBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sortSelectWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  sortLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  sortSelect: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    maxWidth: 190,
  },
  sortSelectText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  sortModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  sortModalCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 32,
  },
  sortOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  sortOptionText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  sortOptionTextActive: {
    color: colors.primary,
    fontWeight: '800',
  },
  quickFiltersRow: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
    alignItems: 'center',
  },
  quickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  quickPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  quickPillTextActive: {
    color: '#ffffff',
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  filterButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterButtonText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.primary,
  },
  filterButtonTextActive: {
    color: '#ffffff',
  },
  filterBadge: {
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primary,
  },
  activeChipsRow: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
    alignItems: 'center',
  },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    maxWidth: 220,
  },
  activeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    flexShrink: 1,
  },
  resetAllBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  resetAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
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
  emptyResetBtn: {
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.primaryLight,
  },
  emptyResetText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  listContent: {
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 40,
  },
});

export default CatalogScreen;
