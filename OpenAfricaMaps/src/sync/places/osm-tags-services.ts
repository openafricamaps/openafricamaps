/** Tags OSM des catégories 10 à 18. */
export const SERVICE_OSM_TAGS: Record<string, string> = {
  // 10. Station-Service
  'amenity:fuel': 'station-service',
  'shop:gas': 'station-service',

  // 11. Hôtel & Hébergement
  'tourism:hotel': 'hotel-hebergement',
  'tourism:guest_house': 'hotel-hebergement',
  'tourism:hostel': 'hotel-hebergement',
  'tourism:motel': 'hotel-hebergement',
  'tourism:apartment': 'hotel-hebergement',

  // 12. Coiffure & Beauté
  'shop:hairdresser': 'coiffure-beaute',
  'shop:beauty': 'coiffure-beaute',
  'shop:massage': 'coiffure-beaute',
  'shop:cosmetics': 'coiffure-beaute',
  'shop:perfumery': 'coiffure-beaute',

  // 13. Mode & Habillement
  'shop:clothes': 'mode-habillement',
  'shop:shoes': 'mode-habillement',
  'shop:fabric': 'mode-habillement',
  'shop:tailor': 'mode-habillement',
  'craft:tailor': 'mode-habillement',
  'shop:jewelry': 'mode-habillement',
  'shop:boutique': 'mode-habillement',
  'shop:fashion_accessories': 'mode-habillement',
  'craft:shoemaker': 'mode-habillement',

  // 14. Garage & Réparation
  'shop:car_repair': 'garage-reparation',
  'shop:motorcycle_repair': 'garage-reparation',
  'shop:tyres': 'garage-reparation',
  'shop:car_parts': 'garage-reparation',
  'amenity:car_wash': 'garage-reparation',
  'craft:car_repair': 'garage-reparation',
  'craft:metal_construction': 'garage-reparation',

  // 15. Éducation & École
  'amenity:school': 'education-ecole',
  'amenity:college': 'education-ecole',
  'amenity:university': 'education-ecole',
  'amenity:kindergarten': 'education-ecole',
  'amenity:library': 'education-ecole',
  'amenity:training': 'education-ecole',

  // 16. Téléphonie & Électronique
  'shop:electronics': 'telephonie-electronique',
  'shop:mobile_phone': 'telephonie-electronique',
  'shop:computer': 'telephonie-electronique',
  'shop:hardware': 'telephonie-electronique',
  'shop:stationery': 'telephonie-electronique',
  'shop:books': 'telephonie-electronique',
  'craft:electronics_repair': 'telephonie-electronique',

  // 17. Services & Administration
  'shop:laundry': 'services-administration',
  'shop:dry_cleaning': 'services-administration',
  'amenity:internet_cafe': 'services-administration',
  'amenity:post_office': 'services-administration',
  'amenity:police': 'services-administration',
  'amenity:townhall': 'services-administration',
  'amenity:courthouse': 'services-administration',
  'office:government': 'services-administration',
  'amenity:embassy': 'services-administration',
  'amenity:community_centre': 'services-administration',
  'aeroway:aerodrome': 'services-administration',
  'aeroway:terminal': 'services-administration',
  'amenity:bus_station': 'services-administration',

  // 18. Sport, Loisirs & Culture
  'leisure:pitch': 'sport-loisirs',
  'leisure:sports_centre': 'sport-loisirs',
  'leisure:stadium': 'sport-loisirs',
  'leisure:park': 'sport-loisirs',
  'leisure:swimming_pool': 'sport-loisirs',
  'tourism:museum': 'sport-loisirs',
  'amenity:cinema': 'sport-loisirs',
  'amenity:theatre': 'sport-loisirs',
};
