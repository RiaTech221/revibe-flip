import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { getCategoryIcon } from '../../utils/categoryIcons';
import { getCategoryImagePath } from '../../utils/categoryImages';
import { formatImageUrl } from '../../utils/imageUrl';
import { colors } from '../../theme/colors';

interface CategoryAvatarProps {
  category: { slug?: string | null; icon?: string | null; name?: string | null };
  size?: number;
  iconSize?: number;
}

/**
 * Avatar circulaire d'une catégorie : photo dédiée (/api/uploads/categories)
 * avec fallback sur l'icône Lucide lorsque l'image est absente ou en échec.
 */
export const CategoryAvatar: React.FC<CategoryAvatarProps> = ({
  category,
  size = 56,
  iconSize = 22,
}) => {
  const [hasError, setHasError] = useState(false);
  const imagePath = getCategoryImagePath(category);
  const imageUrl = imagePath ? formatImageUrl(imagePath) : null;
  const CategoryIcon = getCategoryIcon(category.icon);

  useEffect(() => {
    setHasError(false);
  }, [imageUrl]);

  const circleStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
  };

  if (!imageUrl || hasError) {
    return (
      <View style={[styles.iconCircle, circleStyle]}>
        <CategoryIcon size={iconSize} color={colors.primary} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri: imageUrl }}
      style={[styles.image, circleStyle]}
      onError={() => setHasError(true)}
    />
  );
};

const styles = StyleSheet.create({
  iconCircle: {
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
});

export default CategoryAvatar;
