/**
 * Bouton Panier avec badge (CartButton) ReVibe FliP Mobile
 *
 * Icône panier dans le Header : compteur d'articles + navigation vers l'écran Panier.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ShoppingBag } from 'lucide-react-native';
import { colors } from '../../theme/colors';
import { useCart } from '../../context/CartContext';

export const CartButton: React.FC = () => {
  const navigation = useNavigation<any>();
  const { totalCount } = useCart();

  return (
    <TouchableOpacity
      onPress={() => navigation.navigate('Panier')}
      style={styles.button}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityLabel="Ouvrir le panier"
    >
      <ShoppingBag size={22} color={colors.text} />
      {totalCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{totalCount > 9 ? '9+' : totalCount}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    padding: 4,
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ffffff',
  },
});
