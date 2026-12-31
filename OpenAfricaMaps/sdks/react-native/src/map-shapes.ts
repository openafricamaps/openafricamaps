import type { CoordinateInput } from '@openafricamaps/sdk';
import { BRAND } from './colors';
import {
  lineCoordinates,
  toLngLat,
  type LineGeometry,
  type ZoneGeometry,
} from './geo';
import { IMAGE_SIZE, imageId, type MarkerIcon } from './marker-icons';

/** A point on the map. */
export interface OamMarker {
  /** Unique on the map. */
  id: string;
  point: CoordinateInput;
  /** Written under the point. */
  label?: string;
  color?: string;
  /** 8 by default, 14 with a ready-made icon. */
  radius?: number;
  /**
   * A ready-made icon inside the dot, such as `'motorcycle'` or `'shop'`, or
   * your own picture in its place: `{ source: require('./logo.png') }`. The dot
   * shows until the picture is there, and if it does not load.
   */
  icon?: MarkerIcon;
}

/** A line on the map. */
export interface OamLine {
  id: string;
  /** Positions, latitude first, or a GeoJSON line such as `route.geometry`. */
  points: readonly CoordinateInput[] | LineGeometry;
  color?: string;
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
  color?: string;
  opacity?: number;
}

type Shape = GeoJSON.Point | GeoJSON.LineString | GeoJSON.Polygon;
type Shapes = GeoJSON.FeatureCollection<Shape | GeoJSON.MultiPolygon>;

/** `sides`: the longest side of each picture, once it is known. */
export function markerShapes(
  markers: readonly OamMarker[],
  sides: Record<string, number> = {},
): Shapes {
  return collection(
    markers.map((marker) =>
      feature(
        marker.id,
        { type: 'Point', coordinates: toLngLat(marker.point) },
        {
          color: marker.color ?? BRAND,
          label: marker.label ?? '',
          ...markerSize(marker, sides),
        },
      ),
    ),
  );
}

function markerSize(
  { icon, radius }: OamMarker,
  sides: Record<string, number>,
): Record<string, string | number> {
  const image = imageId(icon);
  if (!image) return { radius: radius ?? 8 };
  if (typeof icon === 'string') {
    // The icon fills six tenths of the dot.
    const size = radius ?? 14;
    return { radius: size, icon: image, scale: size / 20 };
  }
  if (!sides[image]) return { radius: radius ?? 8 };
  const size = icon?.size ?? IMAGE_SIZE;
  return {
    radius: size / 2,
    picture: image,
    scale: size / sides[image],
  };
}

export function lineShapes(lines: readonly OamLine[]): Shapes {
  return collection(
    lines
      .map((line) => ({ line, coordinates: lineCoordinates(line.points) }))
      .filter(({ coordinates }) => coordinates.length > 1)
      .map(({ line, coordinates }) =>
        feature(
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
        feature(zone.id, geometry, {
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
          feature(
            'position',
            { type: 'Point', coordinates: toLngLat(position) },
            { color },
          ),
        ]
      : [],
  );
}

function zoneGeometry(rings: OamZone['rings']): ZoneGeometry {
  return 'type' in rings
    ? rings
    : { type: 'Polygon', coordinates: rings.map((ring) => ring.map(toLngLat)) };
}

function feature<G extends GeoJSON.Geometry>(
  id: string,
  geometry: G,
  properties: Record<string, string | number>,
): GeoJSON.Feature<G> {
  // The id is repeated: the engines do not all give it back on a press.
  return { type: 'Feature', id, geometry, properties: { id, ...properties } };
}

function collection(features: Shapes['features']): Shapes {
  return { type: 'FeatureCollection', features };
}
