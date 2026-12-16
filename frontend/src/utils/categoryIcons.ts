/**
 * Mapping des identifiants d'icônes de catégories (champ Category.icon,
 * noms Lucide stockés en base par le seeder backend) vers les composants
 * lucide-react. Fallback : Tag pour les catégories personnalisées.
 *
 * Miroir de `mobile/src/utils/categoryIcons.ts` pour garder la même
 * identité visuelle entre le web mobile et l'app native.
 */

import {
  Activity,
  Award,
  Baby,
  Feather,
  Footprints,
  Gem,
  Heart,
  Home,
  Layers,
  LucideIcon,
  Moon,
  Palette,
  Shield,
  Shirt,
  Smile,
  Sparkles,
  Tag,
  Watch,
} from 'lucide-react';

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  shirt: Shirt,
  palette: Palette,
  footprints: Footprints,
  watch: Watch,
  baby: Baby,
  heart: Heart,
  home: Home,
  smile: Smile,
  activity: Activity,
  feather: Feather,
  gem: Gem,
  layers: Layers,
  moon: Moon,
  shield: Shield,
  award: Award,
};

export function getCategoryIcon(iconName?: string | null): LucideIcon {
  if (!iconName) return Tag;
  return CATEGORY_ICONS[iconName.toLowerCase()] ?? Tag;
}
