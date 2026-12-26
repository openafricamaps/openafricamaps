import type { CoordinateInput } from '@openafricamaps/sdk';
import { BRAND } from './colors';
import {
  lineCoordinates,
  toLngLat,
  type LineGeometry,
  type ZoneGeometry,
} from './geo';

/** A point on the map. */
export interface OamMarker {
  /** Unique on the map. */
  id: string;
  point: CoordinateInput;
  /** Written under the point. */
  label?: string;
  color?: string;
  radius?: number;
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

export function markerShapes(markers: readonly OamMarker[]): Shapes {
  return collection(
    markers.map((marker) =>
      feature(
        marker.id,
        { type: 'Point', coordinates: toLngLat(marker.point) },
        {
          color: marker.color ?? BRAND,
          radius: marker.radius ?? 8,
          label: marker.label ?? '',
        },
      ),
    ),
  );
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
