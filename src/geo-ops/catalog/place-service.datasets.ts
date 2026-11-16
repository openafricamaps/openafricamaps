import type { DatasetItem } from './dataset.types';

/** Commerces et services du quotidien. */
export const PLACE_SERVICE_DATASETS: DatasetItem[] = [
  {
    key: 'places.food',
    label: 'Restaurants et cafés',
    source: 'osm',
    osmSelectors: ['amenity=restaurant', 'amenity=cafe', 'amenity=fast_food'],
    storage: 'database',
    essential: true,
  },
  {
    key: 'places.lodging',
    label: 'Hôtels et hébergements',
    source: 'osm',
    osmSelectors: ['tourism=hotel', 'tourism=guest_house'],
    storage: 'database',
    essential: true,
  },
  {
    key: 'places.shops',
    label: 'Commerces',
    source: 'osm',
    osmSelectors: ['shop'],
    storage: 'database',
    essential: true,
  },
  {
    key: 'places.banks',
    label: 'Banques et distributeurs',
    source: 'osm',
    osmSelectors: ['amenity=bank', 'amenity=atm'],
    storage: 'database',
    essential: true,
  },
  {
    key: 'places.pharmacies',
    label: 'Pharmacies',
    source: 'osm',
    osmSelectors: ['amenity=pharmacy'],
    storage: 'database',
    essential: true,
  },
  {
    key: 'places.health',
    label: 'Hôpitaux et santé',
    source: 'osm',
    osmSelectors: [
      'amenity=hospital',
      'amenity=clinic',
      'amenity=doctors',
      'healthcare',
    ],
    storage: 'database',
    essential: true,
  },
];
