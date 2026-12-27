import 'server-only';
import type { PlaceItem } from '@openafricamaps/sdk';
import { TRANSIT_STOP } from '@/domain/categories';
import type { Bounds, Place } from '@/domain/place';
import { askOam, isNotFound, remember } from '@/server/oam';
import { city } from '@/lib/env';
import type { PlaceSource } from './place-source';

/** Étiquettes d'OpenStreetMap que la fiche sait montrer. */
const USEFUL_TAGS = [
  'operator',
  'brand',
  'cuisine',
  'stars',
  'emergency',
  'wheelchair',
  'internet_access',
  'takeaway',
  'delivery',
  'description',
  'health_facility:type',
  'atm',
];

export function toPlace(item: PlaceItem): Place {
  const isStop = item.tags.highway === 'bus_stop' || 'public_transport' in item.tags;
  return {
    id: item.id,
    source: 'oam',
    corrected: false,
    isDemo: false,
    name: item.name,
    category: isStop ? TRANSIT_STOP : (item.category?.slug ?? null),
    position: item.location,
    locality: item.geo.locality ? { id: item.geo.locality.id, name: item.geo.locality.name } : null,
    area: item.geo.area?.name ?? null,
    street: item.address,
    landmark: null,
    phone: item.contact.phone,
    website: item.contact.website,
    openingHours: item.openingHours,
    isOpenNow: item.isOpenNow,
    distanceMeters: item.distanceMeters ?? null,
    osmUrl: item.osm?.url ?? null,
    tags: Object.fromEntries(
      USEFUL_TAGS.flatMap((key) => (item.tags[key] ? [[key, item.tags[key]]] : [])),
    ),
    updatedAt: item.updatedAt,
  };
}

function rectangle([west, south, east, north]: Bounds) {
  return {
    type: 'Polygon' as const,
    coordinates: [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ] as [number, number][][],
  };
}

export const oamSource: PlaceSource = {
  id: 'oam',

  async list(query, cursor) {
    const answer = await askOam((oam) =>
      oam.places({
        country: city().country,
        near: query.near,
        bbox: query.bounds,
        radiusMeters: query.radiusMeters,
        locality: query.localityId,
        category: query.category,
        q: query.text,
        openNow: query.openNow || undefined,
        limit: Math.min(query.limit, 100),
        cursor,
      }),
    );
    return {
      places: answer.data
        .map(toPlace)
        // Un arrêt de bus n'est pas une pharmacie, même s'il en porte le nom.
        .filter((place) => !query.category || place.category === query.category),
      nextCursor: answer.meta.nextCursor ?? null,
    };
  },

  async get(id) {
    try {
      return await remember(`place:${id}`, 5 * 60_000, async () =>
        toPlace((await askOam((oam) => oam.place(id))).data),
      );
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  },

  async count({ bounds }) {
    const { data } = await askOam((oam) => oam.aggregatePlaces({ polygon: rectangle(bounds) }));
    return Object.fromEntries(data.categories.flatMap((c) => (c.slug ? [[c.slug, c.count]] : [])));
  },
};
