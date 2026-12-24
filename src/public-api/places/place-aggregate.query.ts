import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import type { LatLng } from '../coordinates';
import type { PlacesAggregateDto } from '../dto/places-aggregate.dto';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import { DEFAULT_RADIUS_METERS } from './place-query.types';

const MAX_POLYGON_POINTS = 1000;

export type AggregateZone =
  | { kind: 'polygon'; rings: [number, number][][] }
  | { kind: 'circle'; center: LatLng; radiusMeters: number };

export interface PlaceAggregate {
  total: number;
  /** Most frequent first. `slug: null` groups places without a category. */
  categories: Array<{
    slug: string | null;
    name: string | null;
    count: number;
  }>;
}

/** Exactly one zone: a GeoJSON polygon, or a center and its radius. */
export function parseAggregateZone(body: PlacesAggregateDto): AggregateZone {
  if (Boolean(body.polygon) === Boolean(body.center)) {
    throw invalid('Provide either `polygon` or `center`, not both.', 'polygon');
  }
  if (body.center) {
    return {
      kind: 'circle',
      center: body.center,
      radiusMeters: body.radiusMeters ?? DEFAULT_RADIUS_METERS,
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

/** Counts places by category inside a zone, without returning them. */
export async function aggregatePlaces(
  prisma: PrismaService,
  zone: AggregateZone,
  categories?: string[],
): Promise<PlaceAggregate> {
  const rows = await prisma.$queryRaw<
    Array<{ slug: string | null; name: string | null; count: number }>
  >`
    SELECT c.slug, c.name, count(*)::int AS count
      FROM places p
      JOIN countries co ON co.id = p."countryId" AND co.status = 'READY'
      LEFT JOIN categories c ON c.id = p."categoryId"
     WHERE ${insideZone(zone)}
       ${categories ? Prisma.sql`AND c.slug = ANY(${categories})` : Prisma.empty}
     GROUP BY c.slug, c.name
     ORDER BY count DESC, c.slug
  `;
  return {
    total: rows.reduce((sum, row) => sum + row.count, 0),
    categories: rows,
  };
}

function insideZone(zone: AggregateZone): Prisma.Sql {
  if (zone.kind === 'circle') {
    const { latitude, longitude } = zone.center;
    return Prisma.sql`ST_DWithin(p.location, ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography, ${zone.radiusMeters})`;
  }
  const geoJson = JSON.stringify({ type: 'Polygon', coordinates: zone.rings });
  // A hand-drawn polygon may cross itself: repaired rather than refused.
  const polygon = Prisma.sql`ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${geoJson}), 4326)), 3)`;
  // The index works on geography, whose long edges follow great circles while
  // GeoJSON edges are straight in degrees: short segments keep both together.
  return Prisma.sql`p.location && ST_Segmentize(${polygon}, 0.25)::geography
       AND ST_Covers(${polygon}, p.location::geometry)`;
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
