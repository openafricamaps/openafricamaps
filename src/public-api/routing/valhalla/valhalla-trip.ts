import type {
  OptimizeRequest,
  OptimizeResult,
} from '../routing-operations.types';
import { postValhalla, valhallaCostingForMode } from './valhalla.config';
import { mapValhallaTripToRoute, type ValhallaTrip } from './valhalla-route';

interface ValhallaOptimizedResponse {
  trip: ValhallaTrip & {
    locations?: Array<{
      lat: number;
      lon: number;
      original_index?: number;
      street?: string;
    }>;
  };
}

export async function valhallaOptimize(
  request: OptimizeRequest,
): Promise<OptimizeResult> {
  const locations = request.waypoints.map((w) => ({
    lat: w.latitude,
    lon: w.longitude,
  }));
  // Valhalla /optimized_route fixes the first location and computes optimal tour;
  // when roundtrip is not false, repeat first waypoint as end anchor.
  const payloadLocations =
    request.roundtrip !== false && locations.length > 1
      ? [...locations, locations[0]]
      : locations;

  const data = await postValhalla<ValhallaOptimizedResponse>(
    '/optimized_route',
    {
      locations: payloadLocations,
      costing: valhallaCostingForMode(request.mode),
      directions_options: { units: 'kilometers' },
    },
  );

  const route = mapValhallaTripToRoute(data.trip, 1);
  const visitedLocs = data.trip.locations ?? [];
  const waypointOrder = request.waypoints.map((_wp, idx) => {
    const found = visitedLocs.findIndex((v) => v.original_index === idx);
    return found >= 0 ? found : idx;
  });

  const waypoints = visitedLocs.map((v, tripIndex) => ({
    inputIndex: v.original_index ?? tripIndex,
    tripIndex,
    location: { latitude: v.lat, longitude: v.lon },
    name: v.street ?? null,
  }));

  return {
    route,
    waypointOrder,
    waypoints,
    engine: 'valhalla',
  };
}
