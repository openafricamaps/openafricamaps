import type { DatasetGroup } from './dataset.types';

export const BOUNDARY_DATASETS: DatasetGroup = {
  key: 'boundaries',
  label: 'Découpage administratif',
  description:
    'Le territoire tel que la loi le définit : régions, cercles, communes. Source OFFICIELLE — COD-AB (OCHA), produite avec les instituts statistiques nationaux. Jamais OpenStreetMap, qui accuse plusieurs réformes de retard : 160 cercles au Mali chez COD-AB, 49 chez OSM.',
  items: [
    {
      key: 'boundaries.country',
      label: 'Frontières du pays',
      source: 'cod_ab',
      osmSelectors: [],
      storage: 'database',
      essential: true,
    },
    {
      key: 'boundaries.adm1',
      label: 'Régions',
      source: 'cod_ab',
      osmSelectors: [],
      storage: 'database',
      essential: true,
    },
    {
      key: 'boundaries.adm2',
      label: 'Cercles et subdivisions',
      source: 'cod_ab',
      osmSelectors: [],
      storage: 'database',
      essential: true,
    },
    {
      key: 'boundaries.adm3',
      label: 'Communes',
      source: 'cod_ab',
      osmSelectors: [],
      storage: 'database',
      essential: true,
    },
  ],
};

export const LOCALITY_DATASETS: DatasetGroup = {
  key: 'localities',
  label: 'Villes, villages et quartiers',
  description:
    "Les lieux habités nommés, là où COD-AB ne descend pas. Depuis l'extrait OSM, vers `localities` ; chacun est rattaché à son aire administrative.",
  items: [
    {
      key: 'localities.osm',
      label: 'Villes, villages et quartiers',
      source: 'osm',
      osmSelectors: [
        'place=city',
        'place=town',
        'place=village',
        'place=hamlet',
        'place=suburb',
        'place=quarter',
        'place=neighbourhood',
      ],
      storage: 'database',
      essential: true,
    },
  ],
};
