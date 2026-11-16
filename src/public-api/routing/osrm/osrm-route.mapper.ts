import { trimAndCleanRouteCoordinates } from '../route-trim';
import type { Route, RoutePoint, TransportMode } from '../routing.types';
import { normalizeManeuvers } from './maneuver-normalizer';
import { SPEED_KMH } from './osrm.config';
import type { OsrmRoute } from './osrm.types';

/** Itinéraire OSRM vers le contrat public, durées corrigées pour la région. */
export function toRoute(
  raw: OsrmRoute,
  mode: TransportMode,
  waypoints?: RoutePoint[],
): Route {
  const distanceMeters = Math.round(raw.distance ?? 0);
  const durationSeconds = Math.max(
    30,
    Math.round((distanceMeters / 1000 / SPEED_KMH[mode]) * 3600),
  );

  const legs = (raw.legs ?? []).map((leg) => {
    const maneuvers = normalizeManeuvers(leg.steps ?? [], mode);
    return {
      distanceMeters: Math.round(leg.distance ?? 0),
      durationSeconds: Math.round(
        ((leg.distance ?? 0) / 1000 / SPEED_KMH[mode]) * 3600,
      ),
      maneuvers,
    };
  });

  const fromPoint = waypoints?.[0];
  const toPoint = waypoints?.[waypoints.length - 1];

  return {
    distanceMeters,
    durationSeconds,
    geometry: {
      type: 'LineString',
      coordinates: trimAndCleanRouteCoordinates(
        raw.geometry?.coordinates ?? [],
        fromPoint,
        toPoint,
      ),
    },
    legs,
  };
}
