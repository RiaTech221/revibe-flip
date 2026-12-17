/**
 * Pills de filtres rapides du catalogue mobile — miroir exact de
 * frontend/src/components/catalog/CatalogQuickPills.tsx :
 *  - « Moins de 10 000 FCFA » (Zap)
 *  - « Dakar uniquement » (MapPin)
 *  - « Comme neuf & Neuf » (Sparkles)
 */

import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MapPin, Sparkles, Zap } from 'lucide-react-native';
import { CatalogFilters } from '../../utils/catalogFilters';

interface CatalogQuickPillsProps {
  filters: CatalogFilters;
  onPatch: (patch: Partial<CatalogFilters>) => void;
}

interface QuickPillProps {
  active: boolean;
  onPress: () => void;
  icon: React.ReactNode;
  label: string;
}

const QuickPill: React.FC<QuickPillProps> = ({ active, onPress, icon, label }) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.8}
    style={[styles.pill, active && styles.pillActive]}
  >
    {icon}
    <Text style={[styles.pillText, active && styles.pillTextActive]}>{label}</Text>
  </TouchableOpacity>
);

export const CatalogQuickPills: React.FC<CatalogQuickPillsProps> = ({ filters, onPatch }) => {
  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.row}>
          <QuickPill
            active={filters.under10k}
            onPress={() => onPatch({ under10k: !filters.under10k, maxPrice: '' })}
            icon={<Zap size={13} color={filters.under10k ? '#fbbf24' : '#f59e0b'} />}
            label="Moins de 10 000 FCFA"
          />
          <QuickPill
            active={filters.dakarOnly}
            onPress={() => onPatch({ dakarOnly: !filters.dakarOnly, city: '' })}
            icon={<MapPin size={13} color={filters.dakarOnly ? '#fda4af' : '#f43f5e'} />}
            label="Dakar uniquement"
          />
          <QuickPill
            active={filters.topCondition}
            onPress={() =>
              onPatch({
                topCondition: !filters.topCondition,
                condition: filters.topCondition ? filters.condition : '',
              })
            }
            icon={
              <Sparkles size={13} color={filters.topCondition ? '#c4b5fd' : '#9333ea'} />
            }
            label="Comme neuf & Neuf"
          />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  pillActive: {
    backgroundColor: '#7e22ce',
    borderColor: '#7e22ce',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
    marginLeft: 6,
    backgroundColor: '#ff0000',
  },
  pillTextActive: {
    color: '#ffffff',
  },
});

export default CatalogQuickPills;
