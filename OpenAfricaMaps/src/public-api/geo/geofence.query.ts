import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import type { GeofenceDto, GeofenceZoneDto } from '../dto/geofence.dto';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import { parseZone, polygonGeometry } from './zone';

export interface GeofencePointResult {
  /** `id` of the point, or its position in the list. */
  point: string;
  /** Zones that contain the point, in the order they were sent. */
  inside: string[];
  /** Closest zone when the point is in none, with the way to its edge. */
  nearest: { zone: string; distanceMeters: number } | null;
}

/**
 * Tells which zones contain each point. Nothing is stored: the caller keeps
 * its zones and sends them with the points.
 */
export async function geofence(
  prisma: PrismaService,
  { points, zones }: GeofenceDto,
): Promise<GeofencePointResult[]> {
  const ids = zones.map(({ id }) => id);
  if (new Set(ids).size !== ids.length) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Two `zones` share the same `id`.',
      'zones',
    );
  }
  const areas = await areaIds(prisma, zones);

  const zoneRows = zones.map((zone, rank) => zoneRow(zone, rank, areas));
  const pointRows = points.map(
    ({ latitude, longitude }, rank) =>
      Prisma.sql`(${rank}::int, ST_SetSRID(ST_MakePoint(${longitude}::float8, ${latitude}::float8), 4326))`,
  );
  const rows = await prisma.$queryRaw<
    Array<{ inside: number[]; nearest: number | null; distance: number | null }>
  >`
    WITH zone (rank, geom, center, radius) AS MATERIALIZED (${Prisma.join(zoneRows, ' UNION ALL ')}),
         point (rank, geom) AS (VALUES ${Prisma.join(pointRows)})
    SELECT i.inside, n.rank AS nearest, n.distance
      FROM point p
      CROSS JOIN LATERAL (
        SELECT COALESCE(array_agg(z.rank ORDER BY z.rank), '{}') AS inside
          FROM zone z
         WHERE CASE WHEN z.radius IS NULL
                    THEN z.geom && p.geom AND ST_Covers(z.geom, p.geom)
                    ELSE ST_DistanceSphere(z.center, p.geom) <= z.radius END
      ) i
      LEFT JOIN LATERAL (
        SELECT z.rank,
               CASE WHEN z.radius IS NULL
                    THEN ST_DistanceSphere(p.geom, ST_ClosestPoint(z.geom, p.geom))
                    ELSE ST_DistanceSphere(z.center, p.geom) - z.radius END AS distance
          FROM zone z
         WHERE i.inside = '{}'
         ORDER BY distance
         LIMIT 1
      ) n ON true
     ORDER BY p.rank
  `;

  return rows.map(({ inside, nearest, distance }, index) => ({
    point: points[index].id ?? String(index),
    inside: inside.map((rank) => ids[rank]),
    nearest:
      nearest === null
        ? null
        : { zone: ids[nearest], distanceMeters: Math.round(Number(distance)) },
  }));
}

function zoneRow(
  zone: GeofenceZoneDto,
  rank: number,
  areas: Map<string, string>,
): Prisma.Sql {
  const none = Prisma.sql`NULL::geometry`;
  if (zone.area !== undefined) {
    return Prisma.sql`SELECT ${rank}::int, a.boundary::geometry, ${none}, NULL::float8 FROM admin_area a WHERE a.id = ${areas.get(zone.area)}`;
  }
  const parsed = parseZone(zone);
  if (parsed.kind === 'polygon') {
    return Prisma.sql`SELECT ${rank}::int, ${polygonGeometry(parsed.rings)}, ${none}, NULL::float8`;
  }
  const { latitude, longitude } = parsed.center;
  return Prisma.sql`SELECT ${rank}::int, ${none}, ST_SetSRID(ST_MakePoint(${longitude}::float8, ${latitude}::float8), 4326), ${parsed.radiusMeters}::float8`;
}

/** Id of every administrative area named, by the id or slug it was given. */
async function areaIds(
  prisma: PrismaService,
  zones: GeofenceZoneDto[],
): Promise<Map<string, string>> {
  const wanted = zones.flatMap(({ area, polygon, center }) => {
    if (area === undefined) return [];
    if (polygon || center) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        'Each zone takes one of `area`, `polygon` or `center`.',
        'zones',
      );
    }
    return area;
  });
  if (wanted.length === 0) return new Map();

  const rows = await prisma.$queryRaw<Array<{ id: string; slug: string }>>`
    SELECT a.id, a.slug
      FROM admin_area a
      JOIN countries c ON c.id = a."countryId" AND c.status = 'READY'
     WHERE (a.id = ANY(${wanted}) OR a.slug = ANY(${wanted}))
       AND a.boundary IS NOT NULL
  `;
  const found = new Map(
    rows.flatMap(({ id, slug }) => [
      [slug, id],
      [id, id],
    ]),
  );
  const missing = wanted.find((area) => !found.has(area));
  if (missing !== undefined) {
    throw PublicApiError.notFound(
      `No administrative area with a boundary matches "${missing}".`,
    );
  }
  return found;
}
