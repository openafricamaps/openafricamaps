import type {
  MapMatchRequest,
  MapMatchResult,
  MatchedPoint,
} from '../routing-operations.types';
import { decodeValhallaPolyline } from './valhalla-polyline';
import { postValhalla, valhallaCostingForMode } from './valhalla.config';
import type { ValhallaTrip } from './valhalla-route';

interface ValhallaTraceResponse {
  trip: ValhallaTrip;
  confidence_score?: number;
}

export async function valhallaMatch(
  request: MapMatchRequest,
): Promise<MapMatchResult> {
  const data = await postValhalla<ValhallaTraceResponse>('/trace_route', {
    shape: request.path.map((p) => ({
      lat: p.latitude,
      lon: p.longitude,
      ...(p.timestamp !== undefined ? { time: p.timestamp } : {}),
    })),
    costing: valhallaCostingForMode(request.mode),
    shape_match: 'map_snap',
    directions_options: { units: 'kilometers' },
  });

  const coordinates: [number, number][] = [];
  for (const leg of data.trip.legs) {
    const legCoords = decodeValhallaPolyline(leg.shape);
    for (let i = 0; i < legCoords.length; i++) {
      if (i === 0 && coordinates.length > 0) continue;
      coordinates.push(legCoords[i]);
    }
  }

  const points: MatchedPoint[] = request.path.map((pt, idx) => {
    const matched =
      coordinates[Math.min(idx, Math.max(0, coordinates.length - 1))];
    return {
      location: matched
        ? { latitude: matched[1], longitude: matched[0] }
        : { latitude: pt.latitude, longitude: pt.longitude },
      offsetMeters: null,
      streetName: null,
      sourceIndex: idx,
    };
  });

  return {
    points,
    geometry: { type: 'LineString', coordinates },
    distanceMeters: Math.round(data.trip.summary.length * 1000),
    confidence:
      typeof data.confidence_score === 'number' ? data.confidence_score : null,
    engine: 'valhalla',
  };
}
