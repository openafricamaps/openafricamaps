import { trimAndCleanRouteCoordinates } from '../route-trim';
import type { Route, RoutePoint, TransportMode } from '../routing.types';
import { resolveDurationSeconds } from './duration';
import { normalizeManeuvers } from './maneuver-normalizer';
import type { OsrmRoute } from './osrm.types';

/** Itinéraire OSRM vers le contrat public, utilisant les durées calibrées du profil. */
export function toRoute(
  raw: OsrmRoute,
  mode: TransportMode,
  waypoints?: RoutePoint[],
  congestion = 1,
): Route {
  const distanceMeters = Math.round(raw.distance ?? 0);
  const durationSeconds = resolveDurationSeconds(
    raw.duration,
    distanceMeters,
    mode,
    { congestion },
  );

  const legs = (raw.legs ?? []).map((leg) => {
    const legMeters = Math.round(leg.distance ?? 0);
    const maneuvers = normalizeManeuvers(leg.steps ?? [], mode, congestion);
    return {
      distanceMeters: legMeters,
      durationSeconds: resolveDurationSeconds(leg.duration, legMeters, mode, {
        congestion,
      }),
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
