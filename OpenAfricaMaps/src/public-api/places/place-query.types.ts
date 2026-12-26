import type { BoundingBox, LatLng } from '../coordinates';
import type { PublicPlace } from '../serializers/place.serializer';

/** Origin of a place: OpenStreetMap, the operator's own places, or Overture. */
export const PLACE_SOURCES = ['osm', 'custom', 'overture'] as const;
export type PlaceSource = (typeof PLACE_SOURCES)[number];

export interface PlaceQuery {
  countryCode?: string;
  areaId?: string;
  localityId?: string;
  categorySlug?: string;
  source?: PlaceSource;
  query?: string;
  near?: LatLng | null;
  radiusMeters?: number;
  bbox?: BoundingBox | null;
  openNow?: boolean;
  limit: number;
  cursor?: string;
}

export interface AlongRoutePlaceQuery {
  coordinates: [number, number][];
  bufferMeters: number;
  categorySlug?: string;
  query?: string;
  openNow?: boolean;
  limit: number;
}

export interface PlacePage {
  places: PublicPlace[];
  nextCursor: string | null;
}

export const DEFAULT_RADIUS_METERS = 5000;
export const MAX_RADIUS_METERS = 50000;
