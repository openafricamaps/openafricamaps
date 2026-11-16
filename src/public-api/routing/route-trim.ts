import { flatDistanceMeters } from './route-geometry';
import { trimRouteEnd } from './route-trim-end';
import { trimRouteStart } from './route-trim-start';

/**
 * Tronque les dépassements d'itinéraire au départ et à l'arrivée :
 * - Au départ : supprime les amorces parasites (ex: OSRM qui démarre sur une
 *   rue transversale derrière le véhicule avant de tourner).
 * - À l'arrivée : supprime les dépassements (ex: OSRM qui continue après le lieu
 *   et tourne dans un autre carrefour).
 */
export function trimRouteCoordinates(
  coordinates: [number, number][],
  from?: { latitude: number; longitude: number },
  to?: { latitude: number; longitude: number },
): [number, number][] {
  if (!coordinates || coordinates.length < 2) return coordinates ?? [];
  const result = trimRouteEnd(trimRouteStart([...coordinates], from), to);
  return result.length >= 2 ? result : coordinates;
}

export function cleanRouteCoordinates(
  coordinates: [number, number][],
): [number, number][] {
  if (!coordinates || coordinates.length < 2) return coordinates ?? [];
  const result: [number, number][] = [coordinates[0]];
  for (let i = 1; i < coordinates.length; i++) {
    const prev = result[result.length - 1];
    const curr = coordinates[i];
    if (flatDistanceMeters(prev[1], prev[0], curr[1], curr[0]) > 0.5) {
      result.push(curr);
    }
  }
  return result.length >= 2 ? result : coordinates;
}

export function trimAndCleanRouteCoordinates(
  coordinates: [number, number][],
  from?: { latitude: number; longitude: number },
  to?: { latitude: number; longitude: number },
): [number, number][] {
  const trimmed = trimRouteCoordinates(coordinates, from, to);
  return cleanRouteCoordinates(trimmed);
}
