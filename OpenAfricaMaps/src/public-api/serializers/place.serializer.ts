import { serializeLatLng } from '../coordinates';
import { evaluateOpeningHours } from '../places/opening-hours';
import { PublicCategoryRef } from './category.serializer';
import type { PublicPlaceRow } from './place-select';

/**
 * Public serializers: one file per entity in `serializers/`.
 *
 * Never return a Prisma entity as is: an explicit serializer is the public
 * contract. Removing a field is a breaking change; adding one is not.
 */

const OSM_TYPES = { n: 'node', w: 'way', r: 'relation' } as const;

export interface PublicPlace {
  /** OSM identity: "n123", "w456" or "r789". */
  id: string;
  name: string;
  location: { latitude: number; longitude: number };
  address: string | null;
  category: PublicCategoryRef | null;
  contact: {
    phone: string | null;
    website: string | null;
  };
  /** Raw OSM `opening_hours` value. */
  openingHours: string | null;
  /** Whether the place is open right now according to `openingHours` and country timezone. */
  isOpenNow: boolean | null;
  geo: {
    country: { code: string; name: string } | null;
    area: {
      id: string;
      name: string;
      level: number;
      localType: string | null;
    } | null;
    locality: { id: string; name: string; kind: string } | null;
  };
  osm: { type: string; id: number; url: string } | null;
  /** Every OSM tag of the element. */
  tags: Record<string, string>;
  /** Only on proximity searches. */
  distanceMeters?: number;
  /** When this place was last read from OpenStreetMap. */
  updatedAt: string;
}

export function serializePlace(
  row: PublicPlaceRow,
  distanceMeters?: number,
): PublicPlace {
  return {
    id: row.id,
    name: row.name,
    location: serializeLatLng(Number(row.latitude), Number(row.longitude)),
    address: row.address ?? null,
    category: row.category
      ? {
          id: row.category.id,
          name: row.category.name,
          slug: row.category.slug,
          icon: row.category.icon ?? null,
        }
      : null,
    contact: {
      phone: row.phone ?? null,
      website: row.website ?? null,
    },
    openingHours: row.openingHours ?? null,
    isOpenNow: evaluateOpeningHours(row.openingHours, {
      timezone: row.country?.timezone ?? null,
    }),
    geo: {
      country: row.country
        ? { code: row.country.code, name: row.country.name }
        : null,
      area: row.adminArea
        ? {
            id: row.adminArea.id,
            name: row.adminArea.name,
            level: row.adminArea.level,
            localType: row.adminArea.localType ?? null,
          }
        : null,
      locality: row.locality
        ? {
            id: row.locality.id,
            name: row.locality.name,
            kind: row.locality.kind,
          }
        : null,
    },
    osm: osmReference(row.id),
    tags: stringTags(row.tags),
    ...(typeof distanceMeters === 'number'
      ? { distanceMeters: Math.round(distanceMeters) }
      : {}),
    updatedAt: new Date(row.syncedAt).toISOString(),
  };
}

/** "n123" → { type: "node", id: 123, url: "https://www.openstreetmap.org/node/123" } */
export function osmReference(placeId: string): PublicPlace['osm'] {
  const type = OSM_TYPES[placeId.charAt(0) as keyof typeof OSM_TYPES];
  const id = Number(placeId.slice(1));
  if (!type || !Number.isSafeInteger(id) || id <= 0) return null;
  return { type, id, url: `https://www.openstreetmap.org/${type}/${id}` };
}

function stringTags(value: unknown): Record<string, string> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const tags: Record<string, string> = {};
  for (const [key, tagValue] of Object.entries(value)) {
    if (typeof tagValue === 'string') tags[key] = tagValue;
  }
  return tags;
}
