/**
 * Écran Catalogue des Catégories (CategoriesScreen) ReVibe FliP Mobile
 *
 * Page dédiée « Toutes les catégories » accessible depuis la section
 * « Catégories populaires » de l'accueil :
 *  * - Grille de grandes cartes (icône Lucide, nom, description)
 *  * - Navigation vers le catalogue filtré au tap sur une catégorie
 */

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Category } from '../types';
import { colors } from '../theme/colors';
import { Header } from '../components/common/Header';
import { productService } from '../services';
import { getCategoryIcon } from '../utils/categoryIcons';

export const CategoriesScreen = ({ navigation }: any) => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    productService
      .getCategories()
      .then(setCategories)
      .catch((err) => console.warn('Error loading categories', err))
      .finally(() => setLoading(false));
  }, []);

  const openCategory = (categoryId: number) => {
    navigation.navigate('MainTabs', {
      screen: 'Catalogue',
      params: { categoryId },
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        showBack
        onBack={() => navigation.goBack()}
        title="Toutes les catégories"
      />

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <FlatList
          data={categories}
          keyExtractor={(item) => item.id.toString()}
          numColumns={2}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const CategoryIcon = getCategoryIcon(item.icon);
            return (
              <TouchableOpacity
                style={styles.cardWrap}
                onPress={() => openCategory(item.id)}
                activeOpacity={0.85}
              >
                <View style={styles.card}>
                  <View style={styles.iconCircle}>
                    <CategoryIcon size={26} color={colors.primary} />
                  </View>
                  <Text style={styles.name} numberOfLines={2}>
                    {item.name}
                  </Text>
                  {item.description ? (
                    <Text style={styles.description} numberOfLines={2}>
                      {item.description}
                    </Text>
                  ) : null}
                  <View style={styles.chevronRow}>
                    <Text style={styles.exploreText}>Explorer</Text>
                    <ChevronRight size={14} color={colors.primary} />
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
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
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    padding: 12,
    paddingBottom: 40,
  },
  cardWrap: {
    flex: 1,
    padding: 6,
  },
  card: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 16,
    alignItems: 'center',
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  name: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 4,
  },
  description: {
    fontSize: 11,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 15,
    marginBottom: 10,
  },
  chevronRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 'auto',
  },
  exploreText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
});

export default CategoriesScreen;
