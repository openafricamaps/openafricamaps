import type { RouteManeuver } from './route-maneuver.types';

const ORDINALS = [
  '',
  'première',
  'deuxième',
  'troisième',
  'quatrième',
  'cinquième',
  'sixième',
  'septième',
  'huitième',
];

/**
 * Distance dite à voix haute. Arrondie, parce que « dans 347 mètres » est à la
 * fois faux — le GPS n'a pas cette précision — et impossible à retenir.
 */
export function spokenDistance(meters: number): string {
  if (meters >= 1000) {
    const km = (meters / 1000).toFixed(1).replace('.', ',');
    return `${km} kilomètres`;
  }
  if (meters >= 100) return `${Math.round(meters / 50) * 50} mètres`;
  return `${Math.max(10, Math.round(meters / 10) * 10)} mètres`;
}

/**
 * Verbe d'action, en deux longueurs.
 *
 * `full`  : la phrase, quand il reste du temps pour l'écouter.
 * `terse` : deux mots, pour l'instant même du virage.
 */
export function actionPhrases(
  maneuver: Pick<RouteManeuver, 'type' | 'modifier' | 'exit'>,
): { full: string; terse: string } {
  const { type, modifier, exit } = maneuver;

  if (type === 'arrive') {
    return { full: 'tu es arrivé', terse: "c'est arrivé" };
  }

  if (type === 'roundabout') {
    const ordinal =
      exit && exit > 0 && exit < ORDINALS.length ? ORDINALS[exit] : null;
    return ordinal
      ? {
          full: `au rond-point, tu prends la ${ordinal} sortie`,
          terse: `${ordinal} sortie`,
        }
      : { full: 'au rond-point, tu prends la sortie', terse: 'au rond-point' };
  }

  switch (modifier) {
    case 'uturn':
      return { full: 'tu fais demi-tour', terse: 'demi-tour' };
    case 'right':
    case 'sharp right':
      return { full: 'tu tournes à droite', terse: 'à droite' };
    case 'left':
    case 'sharp left':
      return { full: 'tu tournes à gauche', terse: 'à gauche' };
    case 'slight right':
      return { full: 'tu serres à droite', terse: 'à droite' };
    case 'slight left':
      return { full: 'tu serres à gauche', terse: 'à gauche' };
    default:
      break;
  }

  if (type === 'fork') {
    return { full: "à l'embranchement, tu continues", terse: 'tout droit' };
  }
  if (type === 'merge') {
    return { full: 'tu rejoins la voie principale', terse: 'insère-toi' };
  }
  if (type === 'ramp') {
    return { full: 'tu prends la bretelle', terse: 'la bretelle' };
  }
  if (type === 'depart') {
    return { full: 'tu démarres', terse: 'départ' };
  }
  return { full: 'tu continues tout droit', terse: 'tout droit' };
}

export function onStreet(name: string | null): string {
  const trimmed = (name ?? '').trim();
  return trimmed ? ` sur ${trimmed}` : '';
}
