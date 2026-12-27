/**
 * Les catégories d'OpenAfricaMaps, traduites d'après leur `slug` : le service
 * les nomme en anglais. L'ordre est celui des listes de choix.
 */
export const CATEGORIES = {
  'restaurant-alimentation': { one: 'Restaurant', many: 'Restaurants' },
  'boulangerie-patisserie': { one: 'Boulangerie', many: 'Boulangeries' },
  pharmacie: { one: 'Pharmacie', many: 'Pharmacies' },
  'sante-clinique': { one: 'Santé', many: 'Hôpitaux et centres de santé' },
  'station-service': { one: 'Station-service', many: 'Stations-service' },
  'hotel-hebergement': { one: 'Hôtel', many: 'Hôtels' },
  'banque-transfert': { one: 'Banque et transfert', many: 'Banques et transferts' },
  supermarche: { one: 'Supermarché', many: 'Supermarchés' },
  'boutique-kiosque': { one: 'Boutique', many: 'Boutiques' },
  'marche-commerce': { one: 'Marché', many: 'Marchés' },
  'services-administration': { one: 'Service public', many: 'Établissements publics' },
  'education-ecole': { one: 'École', many: 'Écoles' },
  'lieu-de-culte': { one: 'Lieu de culte', many: 'Lieux de culte' },
  'coiffure-beaute': { one: 'Coiffure et beauté', many: 'Coiffure et beauté' },
  'mode-habillement': { one: 'Couture et habillement', many: 'Couture et habillement' },
  'telephonie-electronique': { one: 'Téléphonie', many: 'Téléphonie et électronique' },
  'garage-reparation': { one: 'Garage', many: 'Garages' },
  'sport-loisirs': { one: 'Sport et loisirs', many: 'Sport et loisirs' },
} as const;

export type CategorySlug = keyof typeof CATEGORIES;

export const CATEGORY_SLUGS = Object.keys(CATEGORIES) as [CategorySlug, ...CategorySlug[]];

/**
 * Un arrêt de bus nommé « Pharmacie Da » est rangé parmi les pharmacies par
 * OpenAfricaMaps. Le guide lui donne sa propre catégorie.
 */
export const TRANSIT_STOP = 'arret-transport';

export function isCategory(slug: string | null | undefined): slug is CategorySlug {
  return !!slug && Object.hasOwn(CATEGORIES, slug);
}

export function categoryName(slug: string | null | undefined): string {
  if (slug === TRANSIT_STOP) return 'Arrêt de transport';
  return isCategory(slug) ? CATEGORIES[slug].one : 'Lieu';
}

/** Les rubriques du guide, mises en avant. Une rubrique réunit des catégories. */
export const SECTIONS = [
  { slug: 'restaurants', name: 'Restaurants', categories: ['restaurant-alimentation'] },
  { slug: 'pharmacies', name: 'Pharmacies', categories: ['pharmacie'] },
  { slug: 'sante', name: 'Hôpitaux et centres de santé', categories: ['sante-clinique'] },
  { slug: 'stations-service', name: 'Stations-service', categories: ['station-service'] },
  { slug: 'hotels', name: 'Hôtels', categories: ['hotel-hebergement'] },
  { slug: 'banques', name: 'Banques et transferts', categories: ['banque-transfert'] },
  {
    slug: 'commerces',
    name: 'Commerces et marchés',
    categories: ['supermarche', 'boutique-kiosque', 'marche-commerce'],
  },
  {
    slug: 'etablissements-publics',
    name: 'Établissements publics',
    categories: ['services-administration'],
  },
] as const satisfies readonly { slug: string; name: string; categories: readonly CategorySlug[] }[];

/** Les autres catégories, une par rubrique. */
const OTHERS = CATEGORY_SLUGS.filter(
  (slug) => !SECTIONS.some((s) => (s.categories as readonly string[]).includes(slug)),
).map((slug) => ({ slug: slug as string, name: CATEGORIES[slug].many as string, categories: [slug] }));

export interface Section {
  slug: string;
  name: string;
  categories: readonly CategorySlug[];
}

export const MORE_SECTIONS: readonly Section[] = OTHERS;
export const ALL_SECTIONS: readonly Section[] = [...SECTIONS, ...OTHERS];

export function findSection(slug: string | null | undefined): Section | undefined {
  return ALL_SECTIONS.find((s) => s.slug === slug);
}

export function sectionOf(category: string): Section | undefined {
  return ALL_SECTIONS.find((s) => (s.categories as readonly string[]).includes(category));
}
