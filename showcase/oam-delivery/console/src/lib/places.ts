import type { Point } from '@contract';
import type { OamClient } from '@openafricamaps/sdk';

export interface Found extends Point {
  id: string;
  name: string;
  detail: string;
}

/** Au-delà, un quartier du même nom est dans une autre ville. */
const REACH_METERS = 40_000;

function metersBetween(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const x = (b.longitude - a.longitude) * rad * Math.cos(((a.latitude + b.latitude) / 2) * rad);
  const y = (b.latitude - a.latitude) * rad;
  return Math.hypot(x, y) * 6_371_000;
}

/**
 * Cherche un quartier, une rue ou un repère autour d'un point. `autocomplete`
 * rend quatre « Missira » sans dire de quelle ville : on ne garde que ceux
 * d'ici. `search` prend la suite pour les lieux qu'il ne connaît pas.
 */
export async function findPlaces(oam: OamClient, text: string, near: Point): Promise<Found[]> {
  const { data } = await oam.autocomplete({ q: text, country: 'ML', lang: 'fr', at: near, limit: 10 });
  const close = data.flatMap(({ id, name, type, address, location }, index) =>
    location && metersBetween(near, location) < REACH_METERS
      ? [
          {
            id: id ?? `${index}`,
            name,
            detail: address?.suburb ?? address?.city ?? (type === 'locality' ? 'Quartier' : ''),
            ...location,
          },
        ]
      : [],
  );
  if (close.length > 0) return close.slice(0, 6);
  const { data: more } = await oam.search({ q: text, country: 'ML', near, radiusMeters: REACH_METERS, limit: 6 });
  return more.places.map(({ id, name, category, location }) => ({ id, name, detail: category?.name ?? '', ...location }));
}
