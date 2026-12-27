import type { Point } from '@contract';

export interface Fix extends Point {
  /** Millisecondes. */
  at: number;
  accuracy: number | null;
}

const EARTH = 6_371_000;

export function metersBetween(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.sqrt(h));
}

/**
 * Allège une trace avant de la recaler : les positions trop imprécises et les
 * points à moins de `gap` mètres du précédent n'apprennent rien, et un chauffeur
 * arrêté au feu ferait croire à une distance.
 */
export function thin(fixes: readonly Fix[], gap = 15): Fix[] {
  const kept: Fix[] = [];
  for (const fix of fixes) {
    if (fix.accuracy !== null && fix.accuracy > 100) continue;
    const last = kept.at(-1);
    if (last && metersBetween(last, fix) < gap) continue;
    kept.push(fix);
  }
  const end = fixes.at(-1);
  if (end && kept.length > 0 && kept.at(-1) !== end && (end.accuracy ?? 0) <= 100) kept.push(end);
  return kept;
}

/** Morceaux de `size` points au plus, chacun repartant du dernier point du précédent. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length - 1; start += size - 1) {
    chunks.push(items.slice(start, start + size));
  }
  return chunks;
}

export function lengthOf(points: readonly Point[]): number {
  return points.reduce(
    (total, point, index) => (index === 0 ? 0 : total + metersBetween(points[index - 1]!, point)),
    0,
  );
}
