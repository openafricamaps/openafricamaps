import type { RouteManeuver } from '../route-maneuver.types';
import type { TransportMode } from '../routing.types';
import { combineOpposingTurns } from './maneuver-combine';
import { collectManeuvers } from './maneuver-collect';
import type { OsrmStep } from './osrm.types';

/**
 * Normalise les étapes OSRM en manœuvres réellement annonçables.
 *
 * SÉMANTIQUE OSRM : `steps[i].maneuver` est la manœuvre AU DÉBUT de l'étape i,
 * et `steps[i].distance` la longueur parcourue APRÈS elle. La distance à
 * afficher pour la manœuvre i est donc celle de l'étape i-1.
 *
 * Deux corrections, toutes deux déterministes :
 *
 * 1. ROND-POINTS — `maneuver.exit` est conservé. Un rond-point devient UNE
 *    manœuvre portant son numéro de sortie, jamais quatre micro-instructions.
 *
 * 2. MICRO-MANŒUVRES — une suite de segments courts et non décisionnels est
 *    absorbée. Un `turn`, un `uturn`, un embranchement ou un rond-point n'est
 *    JAMAIS absorbé, quelle que soit sa distance : une petite distance peut
 *    correspondre à une vraie décision.
 */
export function normalizeManeuvers(
  steps: OsrmStep[],
  mode: TransportMode,
  congestion = 1,
): RouteManeuver[] {
  if (steps.length === 0) return [];
  return combineOpposingTurns(collectManeuvers(steps, mode, congestion));
}
