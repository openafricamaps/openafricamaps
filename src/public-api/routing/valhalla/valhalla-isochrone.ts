import type {
  IsochroneContour,
  IsochroneRequest,
  IsochroneResult,
} from '../routing-operations.types';
import { postValhalla, valhallaCostingForMode } from './valhalla.config';

interface ValhallaIsochroneFeature {
  properties?: { contour?: number };
  geometry?: {
    type?: string;
    coordinates?: number[][][] | number[][][][];
  };
}

interface ValhallaIsochroneResponse {
  features: ValhallaIsochroneFeature[];
}

export async function valhallaIsochrone(
  request: IsochroneRequest,
): Promise<IsochroneResult> {
  const sortedMinutes = [...request.contourMinutes].sort((a, b) => a - b);
  const data = await postValhalla<ValhallaIsochroneResponse>('/isochrone', {
    locations: [
      { lat: request.center.latitude, lon: request.center.longitude },
    ],
    costing: valhallaCostingForMode(request.mode),
    contours: sortedMinutes.map((time) => ({ time })),
    polygons: true,
  });

  const contours: IsochroneContour[] = sortedMinutes.map((minutes) => {
    const feature = data.features.find(
      (f) => f.properties?.contour === minutes,
    );
    const geom = feature?.geometry;
    let ringCoords: [number, number][][] | null = null;
    if (geom?.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      ringCoords = geom.coordinates as [number, number][][];
    } else if (
      geom?.type === 'MultiPolygon' &&
      Array.isArray(geom.coordinates) &&
      geom.coordinates.length > 0
    ) {
      ringCoords = geom.coordinates[0] as [number, number][][];
    }
    return {
      minutes,
      reachable: ringCoords !== null && ringCoords.length > 0,
      polygon: ringCoords ? { type: 'Polygon', coordinates: ringCoords } : null,
    };
  });

  return {
    center: request.center,
    mode: request.mode,
    contours,
    engine: 'valhalla',
  };
}
