import { tr } from './i18n';

export type Tone = 'neutral' | 'active' | 'good' | 'bad' | 'warn';
interface Status {
  label: string;
  tone: Tone;
}

const MODES: Record<string, string> = {
  motorcycle: tr('Motorcycle', 'Moto'),
  driving: tr('Car', 'Voiture'),
  walking: tr('On foot', 'À pied'),
  cycling: tr('Bicycle', 'Vélo'),
  tricycle: 'Tricycle',
  truck: tr('Truck', 'Camion'),
};
export const modeLabel = (mode: string) => MODES[mode] ?? mode;

/** The service names its categories in English. */
const CATEGORIES: Record<string, string> = {
  'restaurant-alimentation': 'Restaurants',
  'boulangerie-patisserie': tr('Bakeries', 'Boulangeries'),
  pharmacie: 'Pharmacies',
  'sante-clinique': tr('Health', 'Santé'),
  'lieu-de-culte': tr('Places of worship', 'Lieux de culte'),
  supermarche: tr('Supermarkets', 'Supermarchés'),
  'boutique-kiosque': tr('Shops', 'Boutiques'),
  'marche-commerce': tr('Markets', 'Marchés'),
  'banque-transfert': tr('Banks and money transfer', 'Banques et transferts'),
  'station-service': tr('Gas stations', 'Stations-service'),
  'hotel-hebergement': tr('Hotels', 'Hôtels'),
  'coiffure-beaute': tr('Hair and beauty', 'Coiffure et beauté'),
  'mode-habillement': tr('Clothes and tailoring', 'Vêtements et couture'),
  'garage-reparation': 'Garages',
  'education-ecole': tr('Schools', 'Écoles'),
  'telephonie-electronique': tr('Phones', 'Téléphones'),
  'services-administration': tr('Public services', 'Services publics'),
  'sport-loisirs': tr('Sports and leisure', 'Sport et loisirs'),
};
export const categoryLabel = (slug: string | null, name?: string) =>
  (slug && CATEGORIES[slug]) || name || slug || tr('No category', 'Sans catégorie');

export const SOURCES: Record<string, string> = {
  OSM: 'OpenStreetMap',
  OVERTURE: 'Overture Maps',
  CUSTOM: tr('My places', 'Mes lieux'),
};
export const PROVIDERS: Record<string, string> = {
  protomaps: tr('Protomaps (downloaded)', 'Protomaps (téléchargé)'),
  oam: tr('OpenAfricaMaps (built here)', 'OpenAfricaMaps (fabriqué ici)'),
};
export const LOCALITY_KINDS: Record<string, string> = {
  CITY: tr('Cities', 'Grandes villes'),
  TOWN: tr('Towns', 'Villes'),
  VILLAGE: 'Villages',
  HAMLET: tr('Hamlets', 'Hameaux'),
  SUBURB: tr('Suburbs', 'Communes et faubourgs'),
  QUARTER: tr('Quarters', 'Quartiers'),
  NEIGHBOURHOOD: tr('Neighborhoods', 'Petits quartiers'),
};
export const MISSING: Record<string, string> = {
  category: tr('No category', 'Sans catégorie'),
  address: tr('No address', 'Sans adresse'),
  phone: tr('No phone number', 'Sans téléphone'),
  openingHours: tr('No opening hours', 'Sans horaires'),
};

export const JOB_TYPES: Record<string, string> = {
  IMPORT_COUNTRY: tr('Import of a country', "Import d'un pays"),
  REBUILD_ROUTING: tr('Routes computation', 'Calcul des routes'),
  BUILD_TILES: tr('Base map', 'Fond de carte'),
  // No longer started: only past jobs have it.
  REFRESH_TRAFFIC: tr('Traffic speeds (removed)', 'Vitesses de circulation (retiré)'),
};
export const JOB_STATUS: Record<string, Status> = {
  PENDING: { label: tr('Waiting', 'En attente'), tone: 'neutral' },
  RUNNING: { label: tr('Running', 'En cours'), tone: 'active' },
  COMPLETED: { label: tr('Finished', 'Terminé'), tone: 'good' },
  FAILED: { label: tr('Failed', 'Échec'), tone: 'bad' },
  CANCELLED: { label: tr('Canceled', 'Annulé'), tone: 'neutral' },
};

/** The service writes its steps in English. */
export const STEP_NAMES: Record<string, string> = {
  boundaries: tr('Administrative boundaries', 'Limites administratives'),
  download: tr('Download of the OpenStreetMap data', 'Téléchargement des données OpenStreetMap'),
  staging: tr('Preparation of the data', 'Préparation des données'),
  localities: tr('Cities, villages and neighborhoods', 'Villes, villages et quartiers'),
  streets: tr('Streets', 'Rues'),
  places: tr('Places', 'Lieux'),
  stats: tr('Counting', 'Comptage'),
  merge: tr('Merging the countries', 'Réunion des pays'),
  extract: tr('Reading the roads', 'Lecture des routes'),
  partition: tr('Splitting the network', 'Découpage du réseau'),
  customize: tr('Computing the travel times', 'Calcul des durées'),
  switch: tr('Going live', 'Mise en service'),
  source: tr('Source of the map', 'Source de la carte'),
  generate: tr('Building the map', 'Fabrication de la carte'),
  prepare: tr('Copy of the live network', 'Copie du réseau en service'),
};
export const STEP_STATUS: Record<string, Status> = {
  done: { label: tr('Done', 'Fait'), tone: 'good' },
  running: { label: tr('Running', 'En cours'), tone: 'active' },
  failed: { label: tr('Failed', 'Échec'), tone: 'bad' },
  skipped: { label: tr('Skipped', 'Passé'), tone: 'neutral' },
  pending: { label: tr('To come', 'À venir'), tone: 'neutral' },
  missed: { label: tr('Not done', 'Non fait'), tone: 'neutral' },
};

export const COUNTRY_STATUS: Record<string, Status> = {
  not_configured: { label: tr('Empty', 'Vide'), tone: 'neutral' },
  importing: { label: tr('Importing', 'Import en cours'), tone: 'active' },
  imported: { label: tr('Ready', 'Prêt'), tone: 'good' },
  working: { label: tr('Working', 'Travail en cours'), tone: 'active' },
  disabled: { label: tr('Hidden', 'Masqué'), tone: 'warn' },
};
export const REGIONS: Record<string, string> = {
  west: tr('West Africa', "Afrique de l'Ouest"),
  north: tr('North Africa', 'Afrique du Nord'),
  central: tr('Central Africa', 'Afrique centrale'),
  east: tr('East Africa', "Afrique de l'Est"),
  southern: tr('Southern Africa', 'Afrique australe'),
};
export const SCHEDULES: Record<string, string> = {
  manual: tr('Never (by hand)', 'Jamais (à la main)'),
  daily: tr('Every day', 'Chaque jour'),
  weekly: tr('Every week', 'Chaque semaine'),
  monthly: tr('Every month', 'Chaque mois'),
};

export const SCOPES: Record<string, string> = {
  tiles: tr('Base map', 'Fond de carte'),
  styles: tr('Map styles', 'Styles de carte'),
  geocode: tr('Addresses', 'Adresses'),
  places: tr('Places and search', 'Lieux et recherche'),
  routing: tr('Routes', 'Trajets'),
  offline: tr('Offline', 'Hors ligne'),
};

export const SERVICES: Record<string, string> = {
  database: tr('Database', 'Base de données'),
  redis: tr('Fast memory (Redis)', 'Mémoire rapide (Redis)'),
  basemap: tr('Base map', 'Fond de carte'),
  osrm: tr('Car routes', 'Trajets en voiture'),
  osrmMoto: tr('Motorcycle routes', 'Trajets à moto'),
};
/** `/health` answers `ok`, or the version of the map in service. */
export const isServiceUp = (state: string) => state === 'ok' || state.startsWith('version');

export const FEATURES: Record<string, string> = {
  places: tr('Places', 'Lieux'),
  search: tr('Search', 'Recherche'),
  geocoding: tr('Address to position', 'Adresse vers position'),
  batchGeocoding: tr('Addresses in bulk', 'Adresses en lot'),
  reverseGeocoding: tr('Position to address', 'Position vers adresse'),
  plusCodes: tr('Plus Codes', 'Codes Plus'),
  routing: tr('Routes', 'Trajets'),
  navigation: tr('Turn-by-turn navigation', 'Navigation guidée'),
  eta: tr('Arrival time', "Heure d'arrivée"),
  matrix: tr('Distance table', 'Tableau des distances'),
  mapMatching: tr('GPS trace correction', 'Correction de trace GPS'),
  routeOptimization: tr('Rounds', 'Tournées'),
  nearest: tr('Nearest road', 'Route la plus proche'),
  addressValidation: tr('Address validation', "Vérification d'adresse"),
  geofencing: tr('Points in a zone', 'Points dans une zone'),
  timeZone: tr('Time zone', 'Fuseau horaire'),
  isochrone: tr('Travel time zones', 'Zones de temps de trajet'),
  adminAreas: tr('Territory', 'Territoire'),
  vectorTiles: tr('Base map', 'Fond de carte'),
  staticMaps: tr('Map images', 'Images de carte'),
  staticMapsRaster: tr('PNG and WebP images', 'Images PNG et WebP'),
  offlineMaps: tr('Offline maps', 'Cartes hors ligne'),
  trafficFlow: tr('Live traffic', 'Circulation en direct'),
};
