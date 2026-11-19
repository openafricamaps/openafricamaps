import type {
  NearestRequest,
  NearestResult,
  NearestRoad,
} from '../routing-operations.types';
import { postValhalla, valhallaCostingForMode } from './valhalla.config';

interface ValhallaLocateEdge {
  correlated_lat: number;
  correlated_lon: number;
  distance?: number;
  edge_info?: { names?: string[] };
}

interface ValhallaLocateLocation {
  edges?: ValhallaLocateEdge[];
}

export async function valhallaNearest(
  request: NearestRequest,
): Promise<NearestResult> {
  const limit = request.number ?? 1;
  const data = await postValhalla<ValhallaLocateLocation[]>('/locate', {
    locations: [
      {
        lat: request.point.latitude,
        lon: request.point.longitude,
      },
    ],
    costing: valhallaCostingForMode(request.mode),
    verbose: true,
  });

  const edges = data[0]?.edges ?? [];
  const seen = new Set<string>();
  const points: NearestRoad[] = [];
  for (const edge of edges) {
    const key = `${edge.correlated_lat.toFixed(6)},${edge.correlated_lon.toFixed(6)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    points.push({
      location: {
        latitude: edge.correlated_lat,
        longitude: edge.correlated_lon,
      },
      distanceMeters:
        typeof edge.distance === 'number'
          ? Math.round(edge.distance * 100) / 100
          : 0,
      name: edge.edge_info?.names?.[0] ?? null,
    });
    if (points.length >= limit) break;
  }

  return { points, engine: 'valhalla' };
}
