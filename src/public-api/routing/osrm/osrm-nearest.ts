import type {
  NearestRequest,
  NearestResult,
} from '../routing-operations.types';
import type { OsrmServiceCall } from './osrm-client';
import { ENGINE } from './osrm.config';

interface OsrmNearestPayload {
  code?: string;
  waypoints?: Array<{
    location?: [number, number];
    distance?: number;
    name?: string;
  }>;
}

/**
 * Snap-to-road via OSRM `/nearest/v1/`.
 */
export async function osrmNearest(
  request: NearestRequest,
  callOsrm: OsrmServiceCall,
): Promise<NearestResult> {
  const coords = `${request.point.longitude},${request.point.latitude}`;
  const count = Math.min(10, Math.max(1, request.number ?? 1));
  const query = new URLSearchParams({ number: String(count) });

  const { payload, modeFallback } = await callOsrm<OsrmNearestPayload>(
    'nearest',
    request.mode,
    coords,
    query,
  );

  const points = (payload.waypoints ?? []).map((wp) => ({
    location: wp.location
      ? { latitude: wp.location[1], longitude: wp.location[0] }
      : request.point,
    distanceMeters: Math.round((wp.distance ?? 0) * 10) / 10,
    name: wp.name && wp.name.trim().length > 0 ? wp.name.trim() : null,
  }));

  return { points, engine: ENGINE, modeFallback };
}
