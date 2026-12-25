import { meters, type LatLng } from './geo';

/** Letters only, without accents or case, to compare names. */
export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/**
 * Many villages share a name, and the service does not sort them by distance.
 * Keeps its order between different names, the nearest first inside a name.
 */
export function nearestFirst<T extends { title: string; point: LatLng }>(items: T[], near: LatLng, perName = 3): T[] {
  const names = new Map<string, T[]>();
  for (const item of items) {
    const name = plain(item.title);
    names.set(name, [...(names.get(name) ?? []), item]);
  }
  return [...names.values()].flatMap((same) =>
    same.sort((a, b) => meters(a.point, near) - meters(b.point, near)).slice(0, perName),
  );
}

const SAME_PLACE_METERS = 20_000;

/** The results worth framing together: a homonym at the other end of the country is left out. */
export function mainGroup(points: LatLng[], near: LatLng): LatLng[] {
  const closest = Math.min(...points.map((point) => meters(point, near)));
  return points.filter((point) => meters(point, near) <= closest + SAME_PLACE_METERS);
}
