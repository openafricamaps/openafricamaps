import type { PlaceItem } from '@openafricamaps/sdk';
import type { Bounds } from './geo';
import { markOf, type Mark } from './marks';
import { oam } from './oam';
import { createStore } from './store';
import type { NamedPoint } from './tables';

/** A place added by the operator of the service, as every visitor sees it. */
export interface SharedPlace extends NamedPoint, Mark {
  id: string;
}

const PAGE = 100;
const MAX_PAGES = 3;

/** Kept between visits: they stay on the map without a network. */
export const sharedPlaces = createStore<SharedPlace[]>([], 'oam.places');

/**
 * Reads the places of the operator. A few hundred come at once; beyond that,
 * `complete` is false and the map asks again for each area it shows.
 */
export async function loadSharedPlaces(bbox?: Bounds): Promise<{ complete: boolean }> {
  const found: SharedPlace[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, meta } = await oam().places({ source: 'custom', bbox, limit: PAGE, cursor });
    // An older service does not know `source` and would send every place.
    found.push(...data.filter((place) => place.id.startsWith('custom:')).map(toShared));
    cursor = meta.nextCursor ?? undefined;
    if (!cursor) break;
  }
  if (bbox) {
    const seen = new Set(found.map((place) => place.id));
    sharedPlaces.set((known) => [...known.filter((place) => !seen.has(place.id)), ...found]);
  } else {
    sharedPlaces.set(found);
  }
  return { complete: !cursor };
}

const toShared = (place: PlaceItem): SharedPlace => ({
  id: place.id, name: place.name, location: place.location, ...markOf(place.tags, place.category?.slug),
});
