/** Tags OSM des catégories 1 à 9. */
export const DAILY_OSM_TAGS: Record<string, string> = {
  // 1. Restaurant & Alimentation
  'amenity:restaurant': 'restaurant-alimentation',
  'amenity:fast_food': 'restaurant-alimentation',
  'amenity:cafe': 'restaurant-alimentation',
  'amenity:bar': 'restaurant-alimentation',
  'amenity:pub': 'restaurant-alimentation',
  'amenity:ice_cream': 'restaurant-alimentation',
  'amenity:food_court': 'restaurant-alimentation',

  // 2. Boulangerie & Pâtisserie
  'shop:bakery': 'boulangerie-patisserie',
  'shop:pastry': 'boulangerie-patisserie',

  // 3. Pharmacie
  'amenity:pharmacy': 'pharmacie',
  'healthcare:pharmacy': 'pharmacie',

  // 4. Santé & Clinique
  'amenity:hospital': 'sante-clinique',
  'amenity:clinic': 'sante-clinique',
  'amenity:doctors': 'sante-clinique',
  'amenity:dentist': 'sante-clinique',
  'healthcare:hospital': 'sante-clinique',
  'healthcare:clinic': 'sante-clinique',
  'healthcare:centre': 'sante-clinique',
  'healthcare:doctor': 'sante-clinique',
  'healthcare:laboratory': 'sante-clinique',
  'healthcare:blood_donation': 'sante-clinique',

  // 5. Lieu de Culte & Prière
  'amenity:place_of_worship': 'lieu-de-culte',
  'building:mosque': 'lieu-de-culte',
  'building:church': 'lieu-de-culte',
  'religion:muslim': 'lieu-de-culte',
  'religion:christian': 'lieu-de-culte',

  // 6. Supermarché & Hypermarché
  'shop:supermarket': 'supermarche',
  'shop:department_store': 'supermarche',
  'shop:mall': 'supermarche',

  // 7. Boutique & Épicerie
  'shop:convenience': 'boutique-kiosque',
  'shop:general': 'boutique-kiosque',
  'shop:kiosk': 'boutique-kiosque',
  'shop:grocery': 'boutique-kiosque',
  'shop:greengrocer': 'boutique-kiosque',
  'shop:beverages': 'boutique-kiosque',

  // 8. Marché & Halles
  'amenity:marketplace': 'marche-commerce',
  'shop:butcher': 'marche-commerce',
  'shop:seafood': 'marche-commerce',
  'shop:fishmonger': 'marche-commerce',

  // 9. Banque & Transfert
  'amenity:bank': 'banque-transfert',
  'amenity:atm': 'banque-transfert',
  'amenity:bureau_de_change': 'banque-transfert',
  'amenity:money_transfer': 'banque-transfert',
  'shop:money_lender': 'banque-transfert',
};
