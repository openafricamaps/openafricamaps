import { TRANSIT_STOP } from './categories';

/**
 * Une couleur par famille de lieux : on reconnaît une pharmacie avant d'avoir
 * lu son nom. Les mêmes teintes servent à la liste, aux fiches et à la carte.
 * Leurs valeurs pour la page sont dans `globals.css`, sous `[data-tone]`.
 */
export const TONES = {
  terre: { light: '#ad4410', dark: '#f0a26e' },
  feuille: { light: '#17734a', dark: '#6fcfa3' },
  hibiscus: { light: '#b8284c', dark: '#f595a8' },
  or: { light: '#8a5a00', dark: '#e0b25a' },
  nuit: { light: '#6b45bd', dark: '#bba4f2' },
  lagune: { light: '#0c6c78', dark: '#6cc8d2' },
  fleuve: { light: '#2d5cb4', dark: '#8fb1f0' },
  karite: { light: '#9c3185', dark: '#ea9bd8' },
  pierre: { light: '#50608a', dark: '#aab8dd' },
} as const;

export type Tone = keyof typeof TONES;

const BY_CATEGORY: Record<string, Tone> = {
  'restaurant-alimentation': 'terre',
  'boulangerie-patisserie': 'or',
  pharmacie: 'feuille',
  'sante-clinique': 'hibiscus',
  'station-service': 'or',
  'hotel-hebergement': 'nuit',
  'banque-transfert': 'lagune',
  supermarche: 'fleuve',
  'boutique-kiosque': 'fleuve',
  'marche-commerce': 'fleuve',
  'services-administration': 'pierre',
  'education-ecole': 'lagune',
  'lieu-de-culte': 'feuille',
  'coiffure-beaute': 'karite',
  'mode-habillement': 'nuit',
  'telephonie-electronique': 'fleuve',
  'garage-reparation': 'pierre',
  'sport-loisirs': 'terre',
  [TRANSIT_STOP]: 'pierre',
};

export function toneOf(category: string | null | undefined): Tone {
  return (category && BY_CATEGORY[category]) || 'fleuve';
}
