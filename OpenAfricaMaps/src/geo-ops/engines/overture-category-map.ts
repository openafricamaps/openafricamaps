/**
 * Maps Overture Maps Places taxonomy categories (`categories.primary` /
 * `categories.alternate`) to the 18 OpenAfricaMaps category slugs.
 */
const OVERTURE_MAP: Record<string, string> = {
  restaurant: 'restaurant-alimentation',
  fast_food_restaurant: 'restaurant-alimentation',
  cafe: 'restaurant-alimentation',
  coffee_shop: 'restaurant-alimentation',
  bar: 'restaurant-alimentation',
  bistro: 'restaurant-alimentation',
  ice_cream_shop: 'restaurant-alimentation',

  bakery: 'boulangerie-patisserie',
  pastry_shop: 'boulangerie-patisserie',

  pharmacy: 'pharmacie',
  drugstore: 'pharmacie',

  hospital: 'sante-clinique',
  clinic: 'sante-clinique',
  medical_center: 'sante-clinique',
  doctor: 'sante-clinique',
  dentist: 'sante-clinique',
  health_and_medical: 'sante-clinique',

  mosque: 'lieu-de-culte',
  church: 'lieu-de-culte',
  cathedral: 'lieu-de-culte',
  temple: 'lieu-de-culte',
  place_of_worship: 'lieu-de-culte',

  supermarket: 'supermarche',
  grocery_store: 'supermarche',
  hypermarket: 'supermarche',

  convenience_store: 'boutique-kiosque',
  retail: 'boutique-kiosque',
  shopping: 'boutique-kiosque',

  farmers_market: 'marche-commerce',
  market: 'marche-commerce',
  butcher_shop: 'marche-commerce',
  seafood_market: 'marche-commerce',

  bank: 'banque-transfert',
  atm: 'banque-transfert',
  financial_service: 'banque-transfert',
  money_transfer_service: 'banque-transfert',

  gas_station: 'station-service',
  fuel: 'station-service',

  hotel: 'hotel-hebergement',
  motel: 'hotel-hebergement',
  hostel: 'hotel-hebergement',
  guest_house: 'hotel-hebergement',
  lodging: 'hotel-hebergement',

  hair_salon: 'coiffure-beaute',
  barber_shop: 'coiffure-beaute',
  beauty_salon: 'coiffure-beaute',

  clothing_store: 'mode-habillement',
  shoe_store: 'mode-habillement',
  tailor: 'mode-habillement',

  auto_repair: 'garage-reparation',
  automotive_repair: 'garage-reparation',
  car_wash: 'garage-reparation',
  motorcycle_repair: 'garage-reparation',

  school: 'education-ecole',
  high_school: 'education-ecole',
  primary_school: 'education-ecole',
  university: 'education-ecole',
  college: 'education-ecole',
  library: 'education-ecole',

  electronics_store: 'telephonie-electronique',
  mobile_phone_store: 'telephonie-electronique',
  computer_store: 'telephonie-electronique',
  hardware_store: 'telephonie-electronique',

  government_office: 'services-administration',
  city_hall: 'services-administration',
  police_station: 'services-administration',
  post_office: 'services-administration',
  courthouse: 'services-administration',

  stadium: 'sport-loisirs',
  sports_complex: 'sport-loisirs',
  gym: 'sport-loisirs',
  park: 'sport-loisirs',
  museum: 'sport-loisirs',
  movie_theater: 'sport-loisirs',
};

export function mapOvertureCategory(
  primary?: string | null,
  alternates?: string[] | null,
): string | null {
  const candidates = [primary, ...(alternates ?? [])].filter(
    (c): c is string => typeof c === 'string' && c.trim().length > 0,
  );
  for (const raw of candidates) {
    const key = raw
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');
    if (OVERTURE_MAP[key]) return OVERTURE_MAP[key];
    for (const [pattern, slug] of Object.entries(OVERTURE_MAP)) {
      if (key.includes(pattern)) return slug;
    }
  }
  return null;
}
