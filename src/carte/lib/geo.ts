import type { LatLng } from '@openafricamaps/sdk';
import type { Feature, Geometry, Position } from 'geojson';

export type { LatLng };
export type Bounds = [west: number, south: number, east: number, north: number];

const EARTH_METERS_PER_DEGREE = 111_195;
const RAD = Math.PI / 180;

export const toLngLat = (point: LatLng): [number, number] => [point.longitude, point.latitude];
export const fromLngLat = ([longitude, latitude]: Position): LatLng => ({ latitude, longitude });
export const coordinateText = (point: LatLng) =>
  `${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}`;

export function isLatLng(latitude: number, longitude: number): boolean {
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
}

/** Reads "12.6392, -8.0028" (also with ";" or a space between the two). */
export function parseCoordinates(text: string): LatLng | null {
  const match = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text);
  if (!match) return null;
  const [latitude, longitude] = [Number(match[1]), Number(match[2])];
  return isLatLng(latitude, longitude) ? { latitude, longitude } : null;
}

/** "7C4HJXQW+MV", or a short code followed by a place: "JXQW+MV Bamako". */
export function isPlusCode(text: string): boolean {
  return /^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}(\s|$)/i.test(text.trim());
}

export function meters(a: LatLng, b: LatLng): number {
  const x = (b.longitude - a.longitude) * Math.cos(((a.latitude + b.latitude) / 2) * RAD);
  return Math.hypot(x, b.latitude - a.latitude) * EARTH_METERS_PER_DEGREE;
}

/** The point `east` and `north` metres away. */
export function shift(point: LatLng, east: number, north: number): LatLng {
  return {
    latitude: point.latitude + north / EARTH_METERS_PER_DEGREE,
    longitude: point.longitude + east / (EARTH_METERS_PER_DEGREE * Math.cos(point.latitude * RAD)),
  };
}

export function circle(center: LatLng, radiusMeters: number, sides = 64): Position[][] {
  const ring = Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * 2 * Math.PI;
    return toLngLat(shift(center, Math.sin(angle) * radiusMeters, Math.cos(angle) * radiusMeters));
  });
  return [[...ring, ring[0]]];
}

export function lineLength(line: Position[]): number {
  let total = 0;
  for (let i = 1; i < line.length; i += 1) total += meters(fromLngLat(line[i - 1]), fromLngLat(line[i]));
  return total;
}

/** Where a vehicle is, and where it heads, `distance` metres along a line. */
export function along(line: Position[], distance: number): { point: LatLng; heading: number; done: boolean } {
  let left = distance;
  let heading = 0;
  for (let i = 1; i < line.length; i += 1) {
    const [a, b] = [fromLngLat(line[i - 1]), fromLngLat(line[i])];
    const length = meters(a, b);
    if (length === 0) continue;
    heading = bearing(a, b);
    if (left <= length) {
      const t = left / length;
      return {
        point: {
          latitude: a.latitude + t * (b.latitude - a.latitude),
          longitude: a.longitude + t * (b.longitude - a.longitude),
        },
        heading,
        done: false,
      };
    }
    left -= length;
  }
  return { point: fromLngLat(line[line.length - 1]), heading, done: true };
}

export function bearing(a: LatLng, b: LatLng): number {
  const x = (b.longitude - a.longitude) * Math.cos(((a.latitude + b.latitude) / 2) * RAD);
  return (Math.atan2(x, b.latitude - a.latitude) / RAD + 360) % 360;
}

export function boundsOf(geometries: Array<Geometry | null | undefined>): Bounds | null {
  const box: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  const visit = (value: unknown): void => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === 'number') {
      const [lng, lat] = value as Position;
      box[0] = Math.min(box[0], lng);
      box[1] = Math.min(box[1], lat);
      box[2] = Math.max(box[2], lng);
      box[3] = Math.max(box[3], lat);
      return;
    }
    value.forEach(visit);
  };
  for (const geometry of geometries) {
    if (!geometry) continue;
    if (geometry.type === 'GeometryCollection') continue;
    visit(geometry.coordinates);
  }
  return Number.isFinite(box[0]) ? box : null;
}

export const boundsOfPoints = (points: LatLng[]) =>
  boundsOf([{ type: 'MultiPoint', coordinates: points.map(toLngLat) }]);

export function feature(geometry: Geometry, properties: Record<string, unknown> = {}): Feature {
  return { type: 'Feature', geometry, properties };
}
