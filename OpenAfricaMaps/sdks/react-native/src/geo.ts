import {
  formatCoordinate,
  type BoundingBox,
  type CoordinateInput,
  type LatLng,
} from '@openafricamaps/sdk';

/** GeoJSON order: longitude first. */
export type LngLat = [longitude: number, latitude: number];

/** A GeoJSON line, such as `route.geometry`: longitude first. */
export interface LineGeometry {
  type: 'LineString';
  coordinates: LngLat[];
}

/** A GeoJSON zone, such as the `geometry` of an isochrone: longitude first. */
export type ZoneGeometry =
  | { type: 'Polygon'; coordinates: LngLat[][] }
  | { type: 'MultiPolygon'; coordinates: LngLat[][][] };

export function toLngLat(point: CoordinateInput): LngLat {
  const [latitude, longitude] = formatCoordinate(point).split(',').map(Number);
  return [longitude, latitude];
}

export function toLatLng(point: CoordinateInput): LatLng {
  const [longitude, latitude] = toLngLat(point);
  return { latitude, longitude };
}

export function lineCoordinates(
  line: readonly CoordinateInput[] | LineGeometry,
): LngLat[] {
  return 'type' in line ? line.coordinates : line.map(toLngLat);
}

export function boundsAround(points: readonly LngLat[]): BoundingBox {
  const box: BoundingBox = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [lng, lat] of points) {
    box[0] = Math.min(box[0], lng);
    box[1] = Math.min(box[1], lat);
    box[2] = Math.max(box[2], lng);
    box[3] = Math.max(box[3], lat);
  }
  return box;
}

export const METERS_PER_DEGREE = 111_195;

/** Local plane in metres: exact enough at the scale of a town. */
function offsetMeters(from: LatLng, to: LatLng): { x: number; y: number } {
  const middle = (((from.latitude + to.latitude) / 2) * Math.PI) / 180;
  return {
    x: (to.longitude - from.longitude) * METERS_PER_DEGREE * Math.cos(middle),
    y: (to.latitude - from.latitude) * METERS_PER_DEGREE,
  };
}

export function metersBetween(a: LatLng, b: LatLng): number {
  const { x, y } = offsetMeters(a, b);
  return Math.sqrt(x * x + y * y);
}

/** Degrees clockwise from north. */
export function bearingBetween(a: LatLng, b: LatLng): number {
  const { x, y } = offsetMeters(a, b);
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}

/** "80 m", "1.2 km", "34 km". */
export function formatDistance(meters: number): string {
  if (meters < 995) return `${Math.round(meters / 10) * 10} m`;
  if (meters < 9_950) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters / 1000)} km`;
}
