import type { DatasetItem } from './dataset.types';

/** Équipements publics, cultes et transport. */
export const PLACE_CIVIC_DATASETS: DatasetItem[] = [
  {
    key: 'places.schools',
    label: 'Écoles',
    source: 'osm',
    osmSelectors: ['amenity=school', 'amenity=kindergarten'],
    storage: 'database',
    essential: true,
  },
  {
    key: 'places.universities',
    label: 'Universités',
    source: 'osm',
    osmSelectors: ['amenity=university', 'amenity=college'],
    storage: 'database',
    essential: true,
  },
  {
    key: 'places.administration',
    label: 'Administrations',
    source: 'osm',
    osmSelectors: [
      'office=government',
      'amenity=townhall',
      'amenity=police',
      'amenity=courthouse',
    ],
    storage: 'database',
    essential: true,
  },
  {
    key: 'places.fuel',
    label: 'Stations-service',
    source: 'osm',
    osmSelectors: ['amenity=fuel'],
    storage: 'database',
    essential: true,
  },
  {
    key: 'places.markets',
    label: 'Marchés',
    source: 'osm',
    osmSelectors: ['amenity=marketplace'],
    storage: 'database',
    essential: true,
  },
  {
    key: 'places.worship',
    label: 'Lieux religieux',
    source: 'osm',
    osmSelectors: ['amenity=place_of_worship'],
    storage: 'database',
    essential: true,
  },
  {
    key: 'places.transport',
    label: 'Transport',
    source: 'osm',
    osmSelectors: [
      'amenity=bus_station',
      'highway=bus_stop',
      'public_transport',
      'aeroway=aerodrome',
      'aeroway=terminal',
    ],
    storage: 'database',
    essential: true,
  },
];
