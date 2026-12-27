import {
  Banknote,
  Bed,
  BusFront,
  Croissant,
  Fuel,
  GraduationCap,
  HeartPulse,
  Landmark,
  MapPin,
  Mosque,
  Pill,
  Scissors,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Store,
  Trophy,
  Utensils,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { TRANSIT_STOP } from '@/domain/categories';

const ICONS: Record<string, LucideIcon> = {
  'restaurant-alimentation': Utensils,
  'boulangerie-patisserie': Croissant,
  pharmacie: Pill,
  'sante-clinique': HeartPulse,
  'station-service': Fuel,
  'hotel-hebergement': Bed,
  'banque-transfert': Banknote,
  supermarche: ShoppingCart,
  'boutique-kiosque': ShoppingBag,
  'marche-commerce': Store,
  'services-administration': Landmark,
  'education-ecole': GraduationCap,
  'lieu-de-culte': Mosque,
  'coiffure-beaute': Scissors,
  'mode-habillement': Shirt,
  'telephonie-electronique': Smartphone,
  'garage-reparation': Wrench,
  'sport-loisirs': Trophy,
  [TRANSIT_STOP]: BusFront,
};

export function CategoryIcon({ category, className }: { category: string | null | undefined; className?: string }) {
  const Icon = (category && ICONS[category]) || MapPin;
  return <Icon aria-hidden className={className} strokeWidth={1.9} />;
}
