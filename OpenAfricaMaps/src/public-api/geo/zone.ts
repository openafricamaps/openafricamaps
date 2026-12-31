import { numberSetting } from '../../settings/number-settings';
import { Prisma } from '@prisma/client';
import type { LatLng } from '../coordinates';
import type { PolygonDto } from '../dto/places-aggregate.dto';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';

const MAX_POLYGON_POINTS = 1000;

export type Zone =
  | { kind: 'polygon'; rings: [number, number][][] }
  | { kind: 'circle'; center: LatLng; radiusMeters: number };

/** Exactly one zone: a GeoJSON polygon, or a center and its radius. */
export function parseZone(body: {
  polygon?: PolygonDto;
  center?: LatLng;
  radiusMeters?: number;
}): Zone {
  if (Boolean(body.polygon) === Boolean(body.center)) {
    throw invalid('Provide either `polygon` or `center`, not both.', 'polygon');
  }
  if (body.center) {
    return {
      kind: 'circle',
      center: body.center,
      radiusMeters:
        body.radiusMeters ?? numberSetting('OAM_DEFAULT_RADIUS_METERS'),
    };
  }

  const rings = body.polygon!.coordinates.map(parseRing);
  const points = rings.reduce((sum, ring) => sum + ring.length, 0);
  if (points > MAX_POLYGON_POINTS) {
    throw invalid(
      `\`polygon\` is limited to ${MAX_POLYGON_POINTS} points.`,
      'polygon',
    );
  }
  return { kind: 'polygon', rings };
}

/** A hand-drawn polygon may cross itself: repaired rather than refused. */
export function polygonGeometry(rings: [number, number][][]): Prisma.Sql {
  const geoJson = JSON.stringify({ type: 'Polygon', coordinates: rings });
  return Prisma.sql`ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${geoJson}), 4326)), 3)`;
}

function parseRing(raw: unknown, index: number): [number, number][] {
  const field = `polygon.coordinates[${index}]`;
  if (!Array.isArray(raw) || raw.length < 4) {
    throw invalid(
      `\`${field}\` needs at least 4 [lng, lat] points.`,
      'polygon',
    );
  }
  const ring = raw.map((pair: unknown): [number, number] => {
    const [lng, lat] = Array.isArray(pair) ? (pair as unknown[]) : [];
    if (
      typeof lng !== 'number' ||
      typeof lat !== 'number' ||
      !(Math.abs(lng) <= 180 && Math.abs(lat) <= 90)
    ) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_COORDINATES,
        `\`${field}\` must contain [lng, lat] pairs in degrees.`,
        'polygon',
      );
    }
    return [lng, lat];
  });
  const [first, last] = [ring[0], ring[ring.length - 1]];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    throw invalid(
      `\`${field}\` must be closed: repeat the first point at the end.`,
      'polygon',
    );
  }
  return ring;
}

function invalid(message: string, field: string): PublicApiError {
  return PublicApiError.badRequest(
    PublicErrorCode.INVALID_PARAMETER,
    message,
    field,
  );
}
