import type { ReverseGeocodeResult, RouteManeuver, TransportMode } from '@openafricamaps/sdk';
import {
  Banknote, Bike, Building2, Cake, Car, Footprints, Fuel, GraduationCap, HeartPulse, Hotel, Landmark, MapPin,
  Motorbike, Pill, Scissors, Shirt, ShoppingBag, ShoppingCart, Smartphone, Store, Trophy, Truck, Utensils, Wrench,
  type LucideIcon,
} from 'lucide-react';
import { distance } from './format';
import { LANG, tr } from './i18n';
import { SCREENS, type ScreenPath } from '../pages';

/** The name of a screen, in its menu and in its links. */
export const screenLabel = (screen: ScreenPath): string => SCREENS[screen][LANG];

export const MODES: Array<{ id: TransportMode; label: string; icon: LucideIcon }> = [
  { id: 'motorcycle', label: tr('Motorcycle', 'Moto'), icon: Motorbike },
  { id: 'driving', label: tr('Car', 'Voiture'), icon: Car },
  { id: 'walking', label: tr('On foot', 'À pied'), icon: Footprints },
  { id: 'cycling', label: tr('Bicycle', 'Vélo'), icon: Bike },
  { id: 'tricycle', label: 'Tricycle', icon: Motorbike },
  { id: 'truck', label: tr('Truck', 'Camion'), icon: Truck },
];
export const modeLabel = (mode: string) => MODES.find((m) => m.id === mode)?.label ?? mode;

/** The service names its categories in English. */
const CATEGORIES: Record<string, { label: string; icon: LucideIcon }> = {
  'restaurant-alimentation': { label: 'Restaurants', icon: Utensils },
  'boulangerie-patisserie': { label: tr('Bakeries', 'Boulangeries'), icon: Cake },
  pharmacie: { label: 'Pharmacies', icon: Pill },
  'sante-clinique': { label: tr('Health', 'Santé'), icon: HeartPulse },
  'lieu-de-culte': { label: tr('Places of worship', 'Lieux de culte'), icon: Landmark },
  supermarche: { label: tr('Supermarkets', 'Supermarchés'), icon: ShoppingCart },
  'boutique-kiosque': { label: tr('Shops', 'Boutiques'), icon: ShoppingBag },
  'marche-commerce': { label: tr('Markets', 'Marchés'), icon: Store },
  'banque-transfert': { label: tr('Banks and money transfer', 'Banques et transferts'), icon: Banknote },
  'station-service': { label: tr('Gas stations', 'Stations-service'), icon: Fuel },
  'hotel-hebergement': { label: tr('Hotels', 'Hôtels'), icon: Hotel },
  'coiffure-beaute': { label: tr('Hair and beauty', 'Coiffure et beauté'), icon: Scissors },
  'mode-habillement': { label: tr('Clothes and tailoring', 'Vêtements et couture'), icon: Shirt },
  'garage-reparation': { label: 'Garages', icon: Wrench },
  'education-ecole': { label: tr('Schools', 'Écoles'), icon: GraduationCap },
  'telephonie-electronique': { label: tr('Phones', 'Téléphones'), icon: Smartphone },
  'services-administration': { label: tr('Public services', 'Services publics'), icon: Building2 },
  'sport-loisirs': { label: tr('Sports and leisure', 'Sport et loisirs'), icon: Trophy },
};
export const categoryLabel = (slug: string | null | undefined, fallback?: string | null) =>
  (slug && CATEGORIES[slug]?.label) || fallback || tr('No category', 'Sans catégorie');
export const categoryIcon = (slug: string | null | undefined): LucideIcon =>
  (slug && CATEGORIES[slug]?.icon) || MapPin;

export const KINDS: Record<string, string> = {
  CITY: tr('City', 'Grande ville'), TOWN: tr('Town', 'Ville'), VILLAGE: tr('Village', 'Village'), HAMLET: tr('Hamlet', 'Hameau'), SUBURB: tr('Urban commune', 'Commune urbaine'),
  QUARTER: tr('Neighborhood', 'Quartier'), NEIGHBOURHOOD: tr('Small neighborhood', 'Voisinage'),
};
export const kindLabel = (kind: string | null | undefined) =>
  (kind && KINDS[kind.toUpperCase()]) || tr('Locality', 'Localité');

const RESULT_TYPES: Record<string, string> = {
  country: tr('Country', 'Pays'), admin_area: tr('Region or cercle', 'Région ou cercle'), locality: tr('City or neighborhood', 'Ville ou quartier'), plus_code: tr('Plus Code', 'Code Plus'),
};
export const resultType = (type: string) => RESULT_TYPES[type] ?? tr('Street or place', 'Rue ou lieu');

export const DIRECTIONS: Record<string, string> = {
  N: tr('north', 'au nord'), NE: tr('northeast', 'au nord-est'), E: tr('east', 'à l\'est'), SE: tr('southeast', 'au sud-est'), S: tr('south', 'au sud'), SW: tr('southwest', 'au sud-ouest'),
  W: tr('west', 'à l\'ouest'), NW: tr('northwest', 'au nord-ouest'),
};

/** The address of a point in a list: the service writes those in French only. */
export function spokenAddress({ humanAddress, landmark, locality, breadcrumb }: ReverseGeocodeResult): string {
  if (LANG === 'fr') return humanAddress;
  const lead = !landmark ? '' : landmark.distanceMeters < 15 || !landmark.direction
    ? `Next to ${landmark.name}`
    : `${distance(landmark.distanceMeters)} ${DIRECTIONS[landmark.direction]} of ${landmark.name}`;
  return [...new Set([lead, locality?.name, ...breadcrumb.map((area) => area.name).reverse()].filter(Boolean))].join(', ');
}

const TURNS: Record<string, string> = {
  left: tr('Turn left', 'Tournez à gauche'), right: tr('Turn right', 'Tournez à droite'), 'slight left': tr('Bear left', 'Serrez à gauche'),
  'slight right': tr('Bear right', 'Serrez à droite'), 'sharp left': tr('Turn sharply left', 'Tournez franchement à gauche'),
  'sharp right': tr('Turn sharply right', 'Tournez franchement à droite'), straight: tr('Go straight on', 'Continuez tout droit'), uturn: tr('Make a U-turn', 'Faites demi-tour'),
};

/** The text of a manoeuvre. The sentence of the service is for the voice: it holds a distance fixed in advance. */
export function maneuverText(maneuver: RouteManeuver): string {
  const onto = maneuver.streetName ? tr(` onto ${maneuver.streetName}`, ` sur ${maneuver.streetName}`) : '';
  switch (maneuver.type) {
    case 'depart':
      return maneuver.streetName ? tr(`Head along ${maneuver.streetName}`, `Partez sur ${maneuver.streetName}`) : tr('Set off', 'Partez');
    case 'arrive':
      return tr('You have arrived', 'Vous êtes arrivé');
    case 'roundabout':
      return tr(`At the roundabout, take exit ${maneuver.exit ?? 1}${onto}`, `Au rond-point, prenez la sortie ${maneuver.exit ?? 1}${onto}`);
    case 'continue':
      return maneuver.modifier && maneuver.modifier !== 'straight'
        ? `${TURNS[maneuver.modifier]}${onto}`
        : tr(`Continue${onto || ' straight on'}`, `Continuez${onto || ' tout droit'}`);
    default:
      return `${TURNS[maneuver.modifier ?? 'straight']}${onto}`;
  }
}
