import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import type {
  OptimizeRequest,
  OptimizeResult,
} from '../routing-operations.types';
import { orderTour, tourEnds } from '../tour-order';
import type { OsrmServiceCall } from './osrm-client';
import { osrmMatrix } from './osrm-matrix';
import { toRoute } from './osrm-route.mapper';
import { toOptimizedWaypoint, type OsrmWaypoint } from './osrm-trip';
import type { OsrmRoute } from './osrm.types';
import { ENGINE } from './osrm.config';

/**
 * Tour in which some waypoints come before others (`before`). OSRM `/trip`
 * cannot do it: its `/table` gives the durations, `orderTour` the order, and
 * its `/route` the road.
 */
export async function osrmOrderedTrip(
  request: OptimizeRequest,
  callOsrm: OsrmServiceCall,
): Promise<OptimizeResult> {
  const { waypoints, mode, before = [] } = request;
  const roundtrip = request.roundtrip !== false;
  const { durations } = await osrmMatrix(
    { origins: waypoints, destinations: waypoints, mode },
    callOsrm,
  );
  const order = await orderTour({
    durations,
    before,
    roundtrip,
    ...tourEnds(request),
  });
  if (!order) {
    throw PublicApiError.unprocessable(
      PublicErrorCode.NO_ROUTE_FOUND,
      'Could not optimize a route between these waypoints.',
    );
  }

  const path = [...order, ...(roundtrip ? [order[0]] : [])].map(
    (index) => waypoints[index],
  );
  const { payload, modeFallback } = await callOsrm<{
    code?: string;
    routes?: OsrmRoute[];
    waypoints?: OsrmWaypoint[];
  }>(
    'route',
    mode,
    path.map((w) => `${w.longitude},${w.latitude}`).join(';'),
    new URLSearchParams({
      overview: 'full',
      geometries: 'geojson',
      steps: 'true',
      // A driver may turn round at a stop, as `/table` and `/trip` count it.
      continue_straight: 'false',
    }),
  );
  const [route] = payload.routes ?? [];
  if (!route) {
    throw PublicApiError.unprocessable(
      PublicErrorCode.NO_ROUTE_FOUND,
      'Could not optimize a route between these waypoints.',
    );
  }

  return {
    route: toRoute(route, mode, path, request.congestion),
    waypointOrder: order,
    waypoints: order.map((inputIndex, tripIndex) =>
      toOptimizedWaypoint(
        request,
        inputIndex,
        tripIndex,
        payload.waypoints?.[tripIndex],
      ),
    ),
    engine: ENGINE,
    modeFallback,
  };
}
