import type { TransportMode, RouteManeuver } from '@openafricamaps/sdk';
import {
  Banknote, Bike, Building2, Cake, Car, Footprints, Fuel, GraduationCap, HeartPulse, Hotel, Landmark, MapPin,
  Motorbike, Pill, Scissors, Shirt, ShoppingBag, ShoppingCart, Smartphone, Store, Trophy, Truck, Utensils, Wrench,
  type LucideIcon,
} from 'lucide-react';

export const MODES: Array<{ id: TransportMode; label: string; icon: LucideIcon }> = [
  { id: 'motorcycle', label: 'Moto', icon: Motorbike },
  { id: 'driving', label: 'Voiture', icon: Car },
  { id: 'walking', label: 'À pied', icon: Footprints },
  { id: 'cycling', label: 'Vélo', icon: Bike },
  { id: 'tricycle', label: 'Tricycle', icon: Motorbike },
  { id: 'truck', label: 'Camion', icon: Truck },
];
export const modeLabel = (mode: string) => MODES.find((m) => m.id === mode)?.label ?? mode;

/** The service names its categories in English. */
const CATEGORIES: Record<string, { label: string; icon: LucideIcon }> = {
  'restaurant-alimentation': { label: 'Restaurants', icon: Utensils },
  'boulangerie-patisserie': { label: 'Boulangeries', icon: Cake },
  pharmacie: { label: 'Pharmacies', icon: Pill },
  'sante-clinique': { label: 'Santé', icon: HeartPulse },
  'lieu-de-culte': { label: 'Lieux de culte', icon: Landmark },
  supermarche: { label: 'Supermarchés', icon: ShoppingCart },
  'boutique-kiosque': { label: 'Boutiques', icon: ShoppingBag },
  'marche-commerce': { label: 'Marchés', icon: Store },
  'banque-transfert': { label: 'Banques et transferts', icon: Banknote },
  'station-service': { label: 'Stations-service', icon: Fuel },
  'hotel-hebergement': { label: 'Hôtels', icon: Hotel },
  'coiffure-beaute': { label: 'Coiffure et beauté', icon: Scissors },
  'mode-habillement': { label: 'Vêtements et couture', icon: Shirt },
  'garage-reparation': { label: 'Garages', icon: Wrench },
  'education-ecole': { label: 'Écoles', icon: GraduationCap },
  'telephonie-electronique': { label: 'Téléphones', icon: Smartphone },
  'services-administration': { label: 'Services publics', icon: Building2 },
  'sport-loisirs': { label: 'Sport et loisirs', icon: Trophy },
};
export const categoryLabel = (slug: string | null | undefined, fallback?: string | null) =>
  (slug && CATEGORIES[slug]?.label) || fallback || 'Sans catégorie';
export const categoryIcon = (slug: string | null | undefined): LucideIcon =>
  (slug && CATEGORIES[slug]?.icon) || MapPin;

export const KINDS: Record<string, string> = {
  CITY: 'Grande ville', TOWN: 'Ville', VILLAGE: 'Village', HAMLET: 'Hameau', SUBURB: 'Commune urbaine',
  QUARTER: 'Quartier', NEIGHBOURHOOD: 'Voisinage',
};
export const kindLabel = (kind: string | null | undefined) =>
  (kind && KINDS[kind.toUpperCase()]) || 'Localité';

const RESULT_TYPES: Record<string, string> = {
  country: 'Pays', admin_area: 'Région ou cercle', locality: 'Ville ou quartier', plus_code: 'Code Plus',
};
export const resultType = (type: string) => RESULT_TYPES[type] ?? 'Rue ou lieu';

export const DIRECTIONS: Record<string, string> = {
  N: 'au nord', NE: 'au nord-est', E: "à l'est", SE: 'au sud-est', S: 'au sud', SW: 'au sud-ouest',
  W: "à l'ouest", NW: 'au nord-ouest',
};

const TURNS: Record<string, string> = {
  left: 'Tournez à gauche', right: 'Tournez à droite', 'slight left': 'Serrez à gauche',
  'slight right': 'Serrez à droite', 'sharp left': 'Tournez franchement à gauche',
  'sharp right': 'Tournez franchement à droite', straight: 'Continuez tout droit', uturn: 'Faites demi-tour',
};

/** The text of a manoeuvre. The sentence of the service is for the voice: it holds a distance fixed in advance. */
export function maneuverText(maneuver: RouteManeuver): string {
  const onto = maneuver.streetName ? ` sur ${maneuver.streetName}` : '';
  switch (maneuver.type) {
    case 'depart':
      return maneuver.streetName ? `Partez sur ${maneuver.streetName}` : 'Partez';
    case 'arrive':
      return 'Vous êtes arrivé';
    case 'roundabout':
      return `Au rond-point, prenez la sortie ${maneuver.exit ?? 1}${onto}`;
    case 'continue':
      return maneuver.modifier && maneuver.modifier !== 'straight'
        ? `${TURNS[maneuver.modifier]}${onto}`
        : `Continuez${onto || ' tout droit'}`;
    default:
      return `${TURNS[maneuver.modifier ?? 'straight']}${onto}`;
  }
}

export const JOB_TYPES: Record<string, string> = {
  IMPORT_COUNTRY: "Import d'un pays", REBUILD_ROUTING: 'Calcul des routes', BUILD_TILES: 'Fond de carte',
  REFRESH_TRAFFIC: 'Vitesses de circulation',
};
export const JOB_STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: 'En attente', tone: 'neutral' },
  RUNNING: { label: 'En cours', tone: 'active' },
  COMPLETED: { label: 'Terminé', tone: 'good' },
  FAILED: { label: 'Échec', tone: 'bad' },
  CANCELLED: { label: 'Annulé', tone: 'neutral' },
};
export type Tone = 'neutral' | 'active' | 'good' | 'bad' | 'warn';

export const COUNTRY_STATUS: Record<string, { label: string; tone: Tone }> = {
  not_configured: { label: 'Vide', tone: 'neutral' },
  importing: { label: 'Import en cours', tone: 'active' },
  imported: { label: 'Prêt', tone: 'good' },
  working: { label: 'Travail en cours', tone: 'active' },
  disabled: { label: 'Désactivé', tone: 'warn' },
};

export const SCOPES: Record<string, string> = {
  tiles: 'Fond de carte', styles: 'Styles de carte', geocode: 'Adresses', places: 'Lieux et recherche',
  routing: 'Trajets', offline: 'Hors ligne',
};

export const FEATURES: Record<string, string> = {
  places: 'Lieux', search: 'Recherche', geocoding: 'Adresse vers position', batchGeocoding: 'Adresses en lot',
  reverseGeocoding: 'Position vers adresse', plusCodes: 'Codes Plus', routing: 'Itinéraires',
  navigation: 'Navigation guidée', eta: "Heure d'arrivée", matrix: 'Tableau des distances',
  mapMatching: 'Correction de trace GPS', routeOptimization: 'Tournées', nearest: 'Route la plus proche',
  isochrone: 'Zones de temps de trajet', adminAreas: 'Territoire', vectorTiles: 'Fond de carte', staticMaps: 'Images de carte',
  staticMapsRaster: 'Images PNG et WebP', offlineMaps: 'Cartes hors ligne', trafficFlow: 'Circulation en direct',
};
