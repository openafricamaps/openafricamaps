import { classifyOsmElement, isLandmarkStop } from './classify-osm-element';
import { cleanPhoneNumber } from './phone-number';
import { transitStopKey } from './transit-stop';

/** An OSM element, classified and cleaned, ready to be written as a Place. */
export interface PreparedPlace {
  /** Place id derived from the OSM identity: "n123", "w456", "r789". */
  id: string;
  name: string;
  /** Null for a transit stop kept as a landmark only. */
  categorySlug: string | null;
  /** Primary OSM tag, e.g. "amenity=pharmacy". */
  osmKey: string | null;
  latitude: number;
  longitude: number;
  address: string | null;
  phone: string | null;
  website: string | null;
  openingHours: string | null;
  tags: Record<string, string>;
}

/** Keys whose value names what a place IS, in order of precedence. */
const PRIMARY_KEYS = [
  'aeroway',
  'amenity',
  'shop',
  'healthcare',
  'tourism',
  'office',
  'leisure',
  'craft',
  'emergency',
  'historic',
  'man_made',
  'building',
];

/** The tag that says what the element is: "amenity=pharmacy". */
export function primaryOsmKey(tags: Record<string, string>): string | null {
  for (const key of PRIMARY_KEYS) {
    const value = tags[key]?.trim();
    if (value && value !== 'yes') return `${key}=${value}`;
  }
  return transitStopKey(tags);
}

const OSM_TYPE_PREFIX: Record<string, string> = {
  node: 'n',
  way: 'w',
  relation: 'r',
};

/** "node/123" → "n123"; null for anything else. */
export function placeIdFromOsmRef(osmRef: string): string | null {
  const [type, rawId] = osmRef.split('/');
  const prefix = OSM_TYPE_PREFIX[type];
  if (!prefix || !rawId || !/^\d+$/.test(rawId)) return null;
  return `${prefix}${rawId}`;
}

/**
 * Classifies and cleans an OSM element, or rejects it.
 *
 * Returns null for what cannot be served: no OSM identity, no usable name
 * (unsearchable and unlabelled on a map), or no category of the catalogue. A stop
 * named after a known place is kept without a category, as a landmark.
 */
export function preparePlace(params: {
  /** "node/123", "way/456" or "relation/789". */
  osmRef: string;
  tags: Record<string, string>;
  latitude: number;
  longitude: number;
  knownCategories: Set<string>;
}): PreparedPlace | null {
  const { tags } = params;
  const id = placeIdFromOsmRef(params.osmRef);
  if (!id) return null;

  const rawName = tags.name || tags['name:fr'] || tags['name:en'] || tags.brand;
  if (!rawName || rawName.trim().length < 2) return null;
  const name = rawName.trim();

  const categorySlug = classifyOsmElement(tags, name);
  const kept = categorySlug
    ? params.knownCategories.has(categorySlug)
    : isLandmarkStop(tags, name);
  if (!kept) return null;

  const addressParts = [tags['addr:housenumber'], tags['addr:street']].filter(
    Boolean,
  );

  return {
    id,
    name,
    categorySlug,
    osmKey: primaryOsmKey(tags),
    latitude: params.latitude,
    longitude: params.longitude,
    address:
      addressParts.length > 0
        ? addressParts.join(' ')
        : tags['addr:full']?.trim() || null,
    phone: cleanPhoneNumber(tags.phone ?? tags['contact:phone']),
    website: tags.website?.trim() || tags['contact:website']?.trim() || null,
    openingHours: tags.opening_hours?.trim() || null,
    tags,
  };
}
