import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import type {
  OptimizedWaypoint,
  OptimizeRequest,
  OptimizeResult,
} from '../routing-operations.types';
import type { OsrmServiceCall } from './osrm-client';
import { toRoute } from './osrm-route.mapper';
import type { OsrmRoute } from './osrm.types';
import { ENGINE, roadRadiuses } from './osrm.config';

/** A waypoint as OSRM gives it back, moved onto the road. */
export interface OsrmWaypoint {
  location?: [number, number];
  name?: string;
}

interface OsrmTripPayload {
  code?: string;
  trips?: OsrmRoute[];
  waypoints?: Array<
    OsrmWaypoint & { waypoint_index?: number; trips_index?: number }
  >;
}

export function toOptimizedWaypoint(
  request: OptimizeRequest,
  inputIndex: number,
  tripIndex: number,
  waypoint?: OsrmWaypoint,
): OptimizedWaypoint {
  const { location, name } = waypoint ?? {};
  return {
    inputIndex,
    tripIndex,
    location: location
      ? { latitude: location[1], longitude: location[0] }
      : request.waypoints[inputIndex],
    name: name?.trim() || null,
  };
}

/**
 * Route optimization (Travelling Salesman Problem) via OSRM `/trip/v1/`.
 */
export async function osrmTrip(
  request: OptimizeRequest,
  callOsrm: OsrmServiceCall,
): Promise<OptimizeResult> {
  const coords = request.waypoints
    .map((w) => `${w.longitude},${w.latitude}`)
    .join(';');
  const query = new URLSearchParams({
    overview: 'full',
    geometries: 'geojson',
    steps: 'true',
    roundtrip: request.roundtrip === false ? 'false' : 'true',
    radiuses: roadRadiuses(request.waypoints.length),
  });
  if (request.source) query.set('source', request.source);
  if (request.destination) query.set('destination', request.destination);

  const { payload, modeFallback } = await callOsrm<OsrmTripPayload>(
    'trip',
    request.mode,
    coords,
    query,
  );
  const trip = payload.trips?.[0];
  if (!trip) {
    throw PublicApiError.unprocessable(
      PublicErrorCode.NO_ROUTE_FOUND,
      'Could not optimize a route between these waypoints.',
    );
  }

  const rawWaypoints = payload.waypoints ?? [];
  const indexed = rawWaypoints.map((wp, inputIndex) =>
    toOptimizedWaypoint(
      request,
      inputIndex,
      wp.waypoint_index ?? inputIndex,
      wp,
    ),
  );

  const ordered = [...indexed].sort((a, b) => a.tripIndex - b.tripIndex);
  const orderedPoints = ordered.map((w) => w.location);

  return {
    route: toRoute(trip, request.mode, orderedPoints, request.congestion),
    waypointOrder: ordered.map((w) => w.inputIndex),
    waypoints: ordered,
    engine: ENGINE,
    modeFallback,
  };
}
