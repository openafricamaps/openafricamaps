import type { GeocodeResultItem, PlaceItem } from '@openafricamaps/sdk';
import { isPlusCode, parseCoordinates, type LatLng } from './geo';
import { categoryLabel, kindLabel, resultType } from './labels';
import { nearestFirst } from './nearest';
import { addressScope, oam, dataLang } from './oam';
import { openedPack } from './offline';
import type { OfflineEntry } from './offline-search';
import { tr } from './i18n';

/** One line of a result list, whatever its source. */
export interface Found {
  key: string;
  title: string;
  subtitle: string;
  point: LatLng;
  category?: string | null;
  /** Set when `/places/{id}` knows it. */
  placeId?: string;
}

/** Enough to hold every village of a common name: Mali has more than thirty Hamdallaye. */
export const LOOKUP_LIMIT = 50;
const PLACE_ID = /^([nwr]\d+|custom:.+)$/;

export function fromAddress(item: GeocodeResultItem): Found[] {
  // An area whose centre is unknown cannot be shown on the map.
  if (!item.location) return [];
  const [title, ...around] = (item.displayName ?? item.name).split(', ');
  return [
    {
      key: `${item.source}:${item.id ?? item.name}`,
      title,
      subtitle: around.join(', ') || resultType(item.type),
      point: item.location,
      ...(item.id && PLACE_ID.test(item.id) ? { placeId: item.id } : {}),
    },
  ];
}

export function fromPlace(place: PlaceItem): Found {
  const where = place.geo.locality?.name ?? place.geo.area?.name;
  return {
    key: place.id,
    title: place.name,
    subtitle: [categoryLabel(place.category?.slug, place.category?.name), where].filter(Boolean).join(' · '),
    point: place.location,
    category: place.category?.slug ?? null,
    placeId: place.id,
  };
}

export function fromOffline(entry: OfflineEntry): Found {
  const what =
    entry.kind === 'place' ? categoryLabel(entry.category) : entry.kind === 'street' ? tr('Street', 'Rue') : kindLabel(entry.category);
  return {
    key: `offline:${entry.id}`,
    title: entry.name,
    subtitle: [what, entry.area].filter(Boolean).join(' · '),
    point: { latitude: entry.lat, longitude: entry.lng },
    category: entry.kind === 'place' ? entry.category : null,
  };
}

/** Results while typing: coordinates, Plus Codes, then the service or the downloaded map. */
export async function suggest(text: string, near: LatLng): Promise<Found[]> {
  const query = text.trim();
  const point = parseCoordinates(query);
  if (point) return [{ key: 'point', title: query, subtitle: tr('Exact position', 'Position exacte'), point }];

  const offline = openedPack.get();
  if (offline) return offline.search?.search(query, near).map(fromOffline) ?? [];

  const params = { q: query, at: near, lang: dataLang(), ...addressScope(), limit: LOOKUP_LIMIT };
  const { data } = isPlusCode(query) ? await oam().geocode(params) : await oam().autocomplete(params);
  return nearestFirst(data.flatMap(fromAddress), near).slice(0, 8);
}

/** One position for each text, or null. */
export async function locateTexts(texts: string[], near: LatLng): Promise<Array<Found | null>> {
  const { data } = await oam().geocodeBatch(texts.map((q) => ({ q, at: near, lang: dataLang(), ...addressScope(), limit: LOOKUP_LIMIT })));
  const found = texts.map((): Found | null => null);
  for (const item of data) {
    if (item.ok) found[item.index] = nearestFirst(item.results.flatMap(fromAddress), near)[0] ?? null;
  }
  return found;
}
