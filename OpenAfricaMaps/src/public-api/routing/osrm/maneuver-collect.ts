import type { RouteManeuver } from '../route-maneuver.types';
import type { TransportMode } from '../routing.types';
import { resolveDurationSeconds } from './duration';
import {
  importanceOf,
  mapModifier,
  mapType,
  normalizeBearing,
} from './maneuver-mapping';
import { MICRO_MANEUVER_MAX_METERS } from './osrm.config';
import { normalizeIntersections } from './osrm-intersections';
import type { OsrmStep } from './osrm.types';

/**
 * Étapes OSRM vers manœuvres, micro-manœuvres de continuité absorbées.
 *
 * SÉMANTIQUE OSRM : `steps[i].maneuver` est la manœuvre AU DÉBUT de l'étape i,
 * et `steps[i].distance` la longueur parcourue APRÈS elle. La distance à
 * afficher pour la manœuvre i est donc celle de l'étape i-1.
 */
export function collectManeuvers(
  steps: OsrmStep[],
  mode: TransportMode,
  congestion = 1,
): RouteManeuver[] {
  const raw: RouteManeuver[] = [];

  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    const type = mapType(step.maneuver?.type);
    const modifier = mapModifier(step.maneuver?.modifier);

    // Distance à parcourir AVANT la manœuvre = longueur de l'étape précédente.
    const prevStep = i > 0 ? steps[i - 1] : undefined;
    const distanceBefore = prevStep ? Math.round(prevStep.distance ?? 0) : 0;

    const isContinuity =
      (type === 'continue' ||
        modifier === 'slight left' ||
        modifier === 'slight right' ||
        modifier === 'straight') &&
      type !== 'roundabout' &&
      type !== 'arrive' &&
      type !== 'depart';

    // Absorption : un micro-segment de continuité ne produit pas d'entrée.
    if (isContinuity && distanceBefore < MICRO_MANEUVER_MAX_METERS && i > 0) {
      continue;
    }

    // Sur `depart`, OSRM renseigne un modificateur qui décrit l'orientation
    // initiale, pas une manœuvre. Le conserver ferait dire « tu tournes à
    // droite » alors que l'utilisateur n'a encore rien à faire.
    const effectiveModifier = type === 'depart' ? undefined : modifier;

    const location = step.maneuver?.location;
    raw.push({
      type,
      modifier: effectiveModifier,
      exit:
        typeof step.maneuver?.exit === 'number' && step.maneuver.exit > 0
          ? step.maneuver.exit
          : undefined,
      streetName:
        step.name && step.name.trim().length > 0 ? step.name.trim() : null,
      distanceMeters: distanceBefore,
      durationSeconds: resolveDurationSeconds(
        prevStep?.duration,
        distanceBefore,
        mode,
        { congestion, allowZero: true },
      ),
      location: location
        ? { latitude: location[1], longitude: location[0] }
        : { latitude: 0, longitude: 0 },
      importance: importanceOf(type, effectiveModifier),
      bearingBefore: normalizeBearing(step.maneuver?.bearing_before),
      bearingAfter: normalizeBearing(step.maneuver?.bearing_after),
      // Les carrefours de CETTE étape (steps[i], pas la précédente) : le
      // premier est celui de la manœuvre elle-même, les suivants ceux
      // rencontrés en la suivant jusqu'à la prochaine.
      intersections: normalizeIntersections(step.intersections),
    });
  }

  return raw;
}
