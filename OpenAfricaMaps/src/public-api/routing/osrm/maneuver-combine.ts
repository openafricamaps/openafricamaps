import type { RouteManeuver } from '../route-maneuver.types';
import { isOpposite, isStrongTurn } from './maneuver-mapping';
import { COMBINED_MANEUVER_MAX_METERS } from './osrm.config';

/**
 * Combinaison des virages opposés trop rapprochés : « à droite puis tout de
 * suite à gauche » doit être UNE instruction, jamais deux qui se coupent.
 */
export function combineOpposingTurns(raw: RouteManeuver[]): RouteManeuver[] {
  const combined: RouteManeuver[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const current = raw[i];
    const next = raw[i + 1];

    // `depart` et `arrive` ne sont jamais combinés : le départ n'est pas une
    // action à exécuter mais une orientation initiale, et l'arrivée est
    // terminale. Les combiner produisait des absurdités du type
    // « tu pars à droite puis tout de suite à gauche » dès le mètre zéro.
    const combinable =
      current.type !== 'depart' &&
      current.type !== 'arrive' &&
      next?.type !== 'arrive';

    if (
      combinable &&
      next &&
      next.distanceMeters <= COMBINED_MANEUVER_MAX_METERS &&
      isStrongTurn(current.modifier) &&
      isStrongTurn(next.modifier) &&
      isOpposite(current.modifier, next.modifier)
    ) {
      combined.push({
        ...current,
        importance: 'important',
        secondary: {
          type: next.type,
          modifier: next.modifier,
          streetName: next.streetName,
        },
      });
      i += 1;
      continue;
    }
    combined.push(current);
  }

  return combined;
}
