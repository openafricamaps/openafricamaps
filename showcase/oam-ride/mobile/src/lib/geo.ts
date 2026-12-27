import type { Line, Point } from '@contract';

const RADIUS = 6_371_008.8;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

export function metersBetween(a: Point, b: Point): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const samePoint = (a: Point | null | undefined, b: Point | null | undefined) =>
  a === b || (!!a && !!b && a.latitude === b.latitude && a.longitude === b.longitude);

export const linePoints = (line: Line): Point[] =>
  line.coordinates.map(([longitude, latitude]) => ({ latitude, longitude }));

/** Tourne par le plus court : de 350° à 10°, 20° et non 340°. */
export const turn = (from: number, to: number) => from + (((to - from + 540) % 360) - 180);
