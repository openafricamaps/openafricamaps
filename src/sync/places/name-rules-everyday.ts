import type { NameKeywordRule } from './name-keyword-rule';

/** Santé, alimentation et courses. */
export const EVERYDAY_NAME_RULES: NameKeywordRule[] = [
  ['pharmacie', ['pharmacie', 'pharma', 'officine']],
  [
    'sante-clinique',
    [
      'cscom',
      'clinique',
      'hopital',
      'hôpital',
      'dispensaire',
      'maternite',
      'maternité',
      'cabinet medical',
      'cabinet médical',
      'laboratoire',
    ],
  ],
  [
    'boulangerie-patisserie',
    [
      'boulangerie',
      'patisserie',
      'pâtisserie',
      'croissant',
      'viennoiserie',
      'depot de pain',
      'dépôt de pain',
    ],
  ],
  [
    'restaurant-alimentation',
    [
      'restaurant',
      'fast food',
      'fast-food',
      'maquis',
      'dibiterie',
      'lounge',
      'pizzeria',
      'glacier',
      'cafeteria',
      'cafétéria',
    ],
  ],
  [
    'supermarche',
    [
      'supermarche',
      'supermarché',
      'hypermarche',
      'hypermarché',
      'libre service',
      'libre-service',
    ],
  ],
  [
    'marche-commerce',
    [
      'grand marche',
      'grand marché',
      'marche de',
      'marché de',
      'boucherie',
      'poissonnerie',
    ],
  ],
];
