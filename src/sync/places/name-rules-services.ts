import type { NameKeywordRule } from './name-keyword-rule';

/** Argent, carburant, hébergement, beauté, mode, réparation. */
export const SERVICE_NAME_RULES: NameKeywordRule[] = [
  [
    'banque-transfert',
    [
      'orange money',
      'moov money',
      'wave',
      'sama money',
      'banque',
      'ecobank',
      'bdm',
      'bnda',
      'boa',
      'uba',
      'coris',
      'distributeur',
      'gab',
      'atm',
      'microfinance',
    ],
  ],
  [
    'station-service',
    [
      'station',
      'total',
      'shell',
      'oryx',
      'yara',
      'ola energy',
      'somayaf',
      'carburant',
      'gaz butane',
    ],
  ],
  [
    'hotel-hebergement',
    ['hotel', 'hôtel', 'auberge', 'residence', 'résidence', 'motel'],
  ],
  [
    'coiffure-beaute',
    [
      'coiffure',
      'barbier',
      'beaute',
      'beauté',
      'salon de coiffure',
      'onglerie',
      'tresse',
    ],
  ],
  [
    'mode-habillement',
    [
      'tailleur',
      'couture',
      'bazin',
      'wax',
      'pret-a-porter',
      'prêt-à-porter',
      'chaussures',
      'tissu',
    ],
  ],
  [
    'garage-reparation',
    [
      'garage',
      'vulcanisateur',
      'vulca',
      'mecanique',
      'mécanique',
      'lavage auto',
      'lavage moto',
      'tolerie',
      'tôlerie',
    ],
  ],
];
