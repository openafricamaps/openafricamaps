import 'server-only';
import type { Place } from '@/domain/place';
import { city } from '@/lib/env';
import { directory } from '@/sources/directory';

const KEEP_MS = 5 * 60_000;
let last: { at: number; places: Place[] } | undefined;

/**
 * Des lieux ouverts près du centre, de familles variées. La liste est gardée
 * cinq minutes : l'accueil ne sollicite pas OpenAfricaMaps à chaque visite.
 */
export async function openNearCenter(limit: number): Promise<Place[]> {
  if (!last || Date.now() - last.at > KEEP_MS) {
    const { center, radiusMeters } = city();
    try {
      const page = await directory.list({ near: center, radiusMeters, openNow: true, limit: 60 });
      // Pendant une panne, la liste est réduite à la base du guide : on ne la garde pas.
      if (page.sources.oam !== 'ok') return [];
      last = { at: Date.now(), places: page.places };
    } catch {
      return [];
    }
  }
  // Un tour par catégorie, pour ne pas montrer six pharmacies.
  const queues = new Map<string, Place[]>();
  for (const place of last.places) queues.set(place.category ?? '', [...(queues.get(place.category ?? '') ?? []), place]);
  const chosen: Place[] = [];
  while (chosen.length < limit && [...queues.values()].some((queue) => queue.length > 0)) {
    for (const queue of queues.values()) {
      const place = queue.shift();
      if (place && chosen.length < limit) chosen.push(place);
    }
  }
  return chosen;
}
