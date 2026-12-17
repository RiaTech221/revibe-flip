/**
 * Panneau de filtres du catalogue mobile (CatalogFilterSheet)
 *
 * Bottom-sheet reprenant les sections du CatalogFilterSidebar web :
 * tri, catégories, sous-rayons, prix, état, taille, couleur, matière, ville.
 * Les 3 raccourcis rapides (sous 10 000 FCFA / Dakar / comme neuf)
 * restent dans les pills au-dessus de la grille.
 */

import React from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Check, RotateCcw } from 'lucide-react-native';
import { BottomSheetModal } from '../ui/BottomSheetModal';
import { colors } from '../../theme/colors';
import { Category } from '../../types';
import {
  CITIES_LIST,
  COLOR_OPTIONS,
  CONDITION_OPTIONS,
  FABRICS_LIST,
  SIZES_LIST,
  SORT_OPTIONS,
  CATEGORY_SUBCATEGORIES,
  CatalogFilters,
} from '../../utils/catalogFilters';

interface CatalogFilterSheetProps {
  visible: boolean;
  onClose: () => void;
  filters: CatalogFilters;
  onChange: (patch: Partial<CatalogFilters>) => void;
  onReset: () => void;
  categories: Category[];
  selectedCategoryId: number | null;
  onSelectCategory: (id: number | null) => void;
}

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Text style={styles.sectionTitle}>{children}</Text>
);

interface ChipProps {
  label: string;
  active: boolean;
  onPress: () => void;
}

const Chip: React.FC<ChipProps> = ({ label, active, onPress }) => (
  <TouchableOpacity
    onPress={onPress}
    style={[styles.chip, active && styles.chipActive]}
    activeOpacity={0.8}
  >
    <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
      {label}
    </Text>
    {active && <Check size={12} color="#ffffff" />}
  </TouchableOpacity>
);

const OptionRow: React.FC<{ label: string; active: boolean; onPress: () => void }> = ({
  label,
  active,
  onPress,
}) => (
  <TouchableOpacity onPress={onPress} style={styles.optionRow} activeOpacity={0.7}>
    <View style={[styles.radio, active && styles.radioActive]}>
      {active && <View style={styles.radioDot} />}
    </View>
    <Text style={[styles.optionText, active && styles.optionTextActive]}>{label}</Text>
  </TouchableOpacity>
);

export const CatalogFilterSheet: React.FC<CatalogFilterSheetProps> = ({
  visible,
  onClose,
  filters,
  onChange,
  onReset,
  categories,
  selectedCategoryId,
  onSelectCategory,
}: CatalogFilterSheetProps) => {
  const subcategories = selectedCategoryId
    ? CATEGORY_SUBCATEGORIES[String(selectedCategoryId)] || []
    : [];

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title="Filtres"
      subtitle="Affinez votre recherche dans le catalogue"
      footer={
        <View style={styles.footerRow}>
          <TouchableOpacity onPress={onReset} style={styles.resetBtn} activeOpacity={0.8}>
            <RotateCcw size={14} color={colors.textSecondary} />
            <Text style={styles.resetText}>Tout effacer</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} style={styles.applyBtn} activeOpacity={0.85}>
            <Text style={styles.applyText}>Voir les résultats</Text>
          </TouchableOpacity>
        </View>
      }
    >
      {/* Catégories */}
      <SectionTitle>Catégories</SectionTitle>
      <View style={styles.sectionBody}>
        <OptionRow
          label="Tous les rayons"
          active={selectedCategoryId === null}
          onPress={() => onSelectCategory(null)}
        />
        {categories.map((cat) => (
          <OptionRow
            key={cat.id}
            label={cat.name}
            active={selectedCategoryId === cat.id}
            onPress={() => onSelectCategory(selectedCategoryId === cat.id ? null : cat.id)}
          />
        ))}
      </View>

      {/* Tri */}
      <SectionTitle>Tri</SectionTitle>
      <View style={styles.sectionBody}>
        {SORT_OPTIONS.map((opt) => {
          const [sb, sd] = opt.value.split('-');
          const active = filters.sortBy === sb && filters.sortDir === sd;
          return (
            <OptionRow
              key={opt.value}
              label={opt.label}
              active={active}
              onPress={() => onChange({ sortBy: sb, sortDir: sd as 'asc' | 'desc' })}
            />
          );
        })}
      </View>

      {/* Prix */}
      <SectionTitle>Prix (FCFA)</SectionTitle>
      <View style={[styles.sectionBody, styles.priceRow]}>
        <TextInput
          style={styles.priceInput}
          placeholder="Min"
          placeholderTextColor={colors.textSecondary}
          keyboardType="numeric"
          value={filters.minPrice}
          onChangeText={(v) => onChange({ minPrice: v.replace(/[^0-9]/g, '') })}
        />
        <TextInput
          style={styles.priceInput}
          placeholder="Max"
          placeholderTextColor={colors.textSecondary}
          keyboardType="numeric"
          value={filters.maxPrice}
          onChangeText={(v) => onChange({ maxPrice: v.replace(/[^0-9]/g, '') })}
        />
      </View>

      {/* État */}
      <SectionTitle>État de l&apos;article</SectionTitle>
      <View style={styles.sectionBody}>
        {CONDITION_OPTIONS.map((opt) => (
          <OptionRow
            key={opt.value}
            label={opt.label}
            active={filters.condition === opt.value}
            onPress={() =>
              onChange({ condition: filters.condition === opt.value ? '' : opt.value })
            }
          />
        ))}
      </View>

      {/* Taille */}
      <SectionTitle>Taille</SectionTitle>
      <View style={[styles.sectionBody, styles.chipsWrap]}>
        {SIZES_LIST.map((sz) => (
          <Chip
            key={sz}
            label={sz}
            active={filters.size === sz}
            onPress={() => onChange({ size: filters.size === sz ? '' : sz })}
          />
        ))}
      </View>

      {/* Couleur */}
      <SectionTitle>Couleur</SectionTitle>
      <View style={[styles.sectionBody, styles.chipsWrap]}>
        {COLOR_OPTIONS.map((col) => (
          <TouchableOpacity
            key={col.name}
            onPress={() => onChange({ color: filters.color === col.name ? '' : col.name })}
            activeOpacity={0.8}
            style={[
              styles.colorDot,
              { backgroundColor: col.hex },
              filters.color === col.name && styles.colorDotActive,
            ]}
            accessibilityLabel={col.name}
          />
        ))}
        {filters.color ? (
          <Chip label={filters.color} active onPress={() => onChange({ color: '' })} />
        ) : null}
      </View>

      {/* Matières */}
      <SectionTitle>Matières phares</SectionTitle>
      <View style={[styles.sectionBody, styles.chipsWrap]}>
        {FABRICS_LIST.map((fab) => (
          <Chip
            key={fab}
            label={fab}
            active={filters.fabric === fab}
            onPress={() => onChange({ fabric: filters.fabric === fab ? '' : fab })}
          />
        ))}
      </View>

      {/* Localisation */}
      <SectionTitle>Localisation</SectionTitle>
      <View style={[styles.sectionBody, styles.chipsWrap]}>
        <Chip
          label="Tout le Sénégal"
          active={!filters.city}
          onPress={() => onChange({ city: '', dakarOnly: false })}
        />
        {CITIES_LIST.map((ct) => (
          <Chip
            key={ct}
            label={ct}
            active={filters.city === ct}
            onPress={() => onChange({ city: filters.city === ct ? '' : ct, dakarOnly: false })}
          />
        ))}
      </View>

      {/* Sous-rayons (si une catégorie est sélectionnée via les pills) */}
      {subcategories.length > 0 && (
        <>
          <SectionTitle>Sous-rayons</SectionTitle>
          <View style={styles.sectionBody}>
            {subcategories.map((sub) => (
              <OptionRow
                key={sub.query}
                label={sub.label}
                active={filters.subcategory === sub.query}
                onPress={() =>
                  onChange({
                    subcategory: filters.subcategory === sub.query ? '' : sub.query,
                  })
                }
              />
            ))}
          </View>
        </>
      )}
    </BottomSheetModal>
  );
};

const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 18,
    marginBottom: 8,
  },
  sectionBody: {
    gap: 4,
  },
  priceRow: {
    flexDirection: 'row',
    gap: 10,
  },
  priceInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    backgroundColor: colors.white,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
    maxWidth: 160,
  },
  chipTextActive: {
    color: '#ffffff',
  },
  colorDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.border,
  },
  colorDotActive: {
    borderColor: colors.primary,
    transform: [{ scale: 1.2 }],
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    paddingHorizontal: 4,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    borderColor: colors.primary,
  },
  radioDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: colors.primary,
  },
  optionText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    flex: 1,
  },
  optionTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  resetText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  applyBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  applyText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
});

export default CatalogFilterSheet;
