import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import type {
  OptimizeRequest,
  OptimizeResult,
} from '../routing-operations.types';
import type { OsrmServiceCall } from './osrm-client';
import { toRoute } from './osrm-route.mapper';
import type { OsrmRoute } from './osrm.types';
import { ENGINE } from './osrm.config';

interface OsrmTripPayload {
  code?: string;
  trips?: OsrmRoute[];
  waypoints?: Array<{
    waypoint_index?: number;
    trips_index?: number;
    location?: [number, number];
    name?: string;
  }>;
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
  const indexed = rawWaypoints.map((wp, inputIndex) => ({
    inputIndex,
    tripIndex: wp.waypoint_index ?? inputIndex,
    location: wp.location
      ? { latitude: wp.location[1], longitude: wp.location[0] }
      : request.waypoints[inputIndex],
    name: wp.name && wp.name.trim().length > 0 ? wp.name.trim() : null,
  }));

  const ordered = [...indexed].sort((a, b) => a.tripIndex - b.tripIndex);
  const orderedPoints = ordered.map((w) => w.location);

  return {
    route: toRoute(trip, request.mode, orderedPoints),
    waypointOrder: ordered.map((w) => w.inputIndex),
    waypoints: ordered,
    engine: ENGINE,
    modeFallback,
  };
}
