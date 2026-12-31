import { formatCoordinate } from '../client';
import type { BoundingBox, CoordinateInput, LatLng, LngLat } from '../types';
import {
  IMAGE_SIZE,
  imageId,
  type OamIcon,
  type OamMarkerImage,
} from './icons';

export type { LngLat };

export const BRAND = '#C4502A';
export const POSITION = '#2563EB';

/** A GeoJSON line, such as `route.geometry`: longitude first. */
export interface LineGeometry {
  type: 'LineString';
  coordinates: LngLat[];
}

/** A GeoJSON zone, such as the `geometry` of an isochrone: longitude first. */
export type ZoneGeometry =
  | { type: 'Polygon'; coordinates: LngLat[][] }
  | { type: 'MultiPolygon'; coordinates: LngLat[][][] };

/** A point on the map. */
export interface OamMarker {
  /** Unique on the map. */
  id: string;
  point: CoordinateInput;
  /** Written under the point, as plain text. */
  label?: string;
  /** Default `#C4502A`. */
  color?: string;
  /** In pixels: 8 by default, 14 with a ready-made icon. */
  radius?: number;
  /**
   * A ready-made icon inside the dot, such as `'motorcycle'` or `'shop'`, or
   * your own picture in its place: `{ url: '/logo.png' }`. The dot shows until
   * the picture is there, and if it does not load.
   */
  icon?: OamIcon | OamMarkerImage;
}

/** A line on the map. */
export interface OamLine {
  id: string;
  /**
   * Positions, latitude first, or a GeoJSON line such as `route.geometry`:
   * give it whole, since its `coordinates` have the longitude first.
   */
  points: readonly CoordinateInput[] | LineGeometry;
  /** Default `#C4502A`. */
  color?: string;
  /** In pixels, 6 by default. */
  width?: number;
}

/** A filled zone. */
export interface OamZone {
  id: string;
  /**
   * An outline then its holes, latitude first, or a GeoJSON polygon such as
   * the `geometry` of an isochrone or the `boundary` of a locality.
   */
  rings: readonly (readonly CoordinateInput[])[] | ZoneGeometry;
  /** Default `#C4502A`. */
  color?: string;
  /** Default 0.2. */
  opacity?: number;
}

interface Shape {
  type: 'Feature';
  geometry:
    { type: 'Point'; coordinates: LngLat } | LineGeometry | ZoneGeometry;
  properties: Record<string, string | number>;
}

export interface Shapes {
  type: 'FeatureCollection';
  features: Shape[];
}

/** `loaded` holds the images that the map engine has. */
export function markerShapes(
  markers: readonly OamMarker[],
  loaded: { has: (image: string) => boolean },
): Shapes {
  return collection(
    markers.map((marker) =>
      shape(
        marker.id,
        { type: 'Point', coordinates: toLngLat(marker.point) },
        {
          color: marker.color ?? BRAND,
          label: marker.label ?? '',
          ...markerSize(marker, loaded),
        },
      ),
    ),
  );
}

function markerSize(
  { icon, radius }: OamMarker,
  loaded: { has: (image: string) => boolean },
): Shape['properties'] {
  const image = imageId(icon);
  if (!image) return { radius: radius ?? 8 };
  if (typeof icon === 'object') {
    return loaded.has(image)
      ? {
          radius: (icon.size ?? IMAGE_SIZE) / 2,
          picture: image,
          scale: 1,
        }
      : { radius: radius ?? 8 };
  }
  // The icon fills six tenths of the dot. Its room is kept while it loads.
  const size = radius ?? 14;
  return loaded.has(image)
    ? { radius: size, icon: image, scale: size / 20 }
    : { radius: size };
}

export function lineShapes(lines: readonly OamLine[]): Shapes {
  return collection(
    lines
      .map((line) => ({ line, coordinates: lineCoordinates(line.points) }))
      .filter(({ coordinates }) => coordinates.length > 1)
      .map(({ line, coordinates }) =>
        shape(
          line.id,
          { type: 'LineString', coordinates },
          { color: line.color ?? BRAND, width: line.width ?? 6 },
        ),
      ),
  );
}

export function zoneShapes(zones: readonly OamZone[]): Shapes {
  return collection(
    zones
      .map((zone) => ({ zone, geometry: zoneGeometry(zone.rings) }))
      .filter(({ geometry }) => geometry.coordinates.length > 0)
      .map(({ zone, geometry }) =>
        shape(zone.id, geometry, {
          color: zone.color ?? BRAND,
          opacity: zone.opacity ?? 0.2,
        }),
      ),
  );
}

export function positionShapes(
  position: CoordinateInput | null | undefined,
  color: string,
): Shapes {
  return collection(
    position
      ? [
          shape(
            'position',
            { type: 'Point', coordinates: toLngLat(position) },
            { color },
          ),
        ]
      : [],
  );
}

export function toLngLat(point: CoordinateInput): LngLat {
  const [latitude, longitude] = formatCoordinate(point)
    .split(',')
    .map((part) => (part.trim() === '' ? NaN : Number(part)));
  if (!(Math.abs(latitude) <= 90) || !Number.isFinite(longitude)) {
    throw new TypeError(
      `Invalid position: ${JSON.stringify(point)}. Write the latitude first, e.g. [12.6392, -8.0028].`,
    );
  }
  return [longitude, latitude];
}

export function toLatLng({ lng, lat }: { lng: number; lat: number }): LatLng {
  return { latitude: lat, longitude: lng };
}

export function lineCoordinates(
  line: readonly CoordinateInput[] | LineGeometry,
): LngLat[] {
  return 'type' in line ? line.coordinates : line.map(toLngLat);
}

export function boundsAround(points: readonly LngLat[]): BoundingBox {
  const box: BoundingBox = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [lng, lat] of points) {
    box[0] = Math.min(box[0], lng);
    box[1] = Math.min(box[1], lat);
    box[2] = Math.max(box[2], lng);
    box[3] = Math.max(box[3], lat);
  }
  return box;
}

function zoneGeometry(rings: OamZone['rings']): ZoneGeometry {
  return 'type' in rings
    ? rings
    : { type: 'Polygon', coordinates: rings.map((ring) => ring.map(toLngLat)) };
}

function shape(
  id: string,
  geometry: Shape['geometry'],
  properties: Shape['properties'],
): Shape {
  return { type: 'Feature', geometry, properties: { id, ...properties } };
}

function collection(features: Shape[]): Shapes {
  return { type: 'FeatureCollection', features };
}
