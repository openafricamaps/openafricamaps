import type { BoundingBox, LatLng } from '../coordinates';
import type { PublicPlace } from '../serializers/place.serializer';

export interface PlaceQuery {
  countryCode?: string;
  areaId?: string;
  localityId?: string;
  categorySlug?: string;
  query?: string;
  near?: LatLng | null;
  radiusMeters?: number;
  bbox?: BoundingBox | null;
  limit: number;
  cursor?: string;
}

export interface PlacePage {
  places: PublicPlace[];
  nextCursor: string | null;
}

export const DEFAULT_RADIUS_METERS = 5000;
export const MAX_RADIUS_METERS = 50000;
