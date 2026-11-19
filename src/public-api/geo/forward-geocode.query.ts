import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';

export interface ForwardGeocodeParams {
  query: string;
  countryCode?: string;
  lang?: string;
  limit: number;
}

/**
 * Direct geocoding of administrative areas, localities and countries via `geo_names`.
 *
 * Filters on `c.status = 'READY'` and optional `countryCode` INSIDE the SQL
 * query BEFORE `LIMIT`, preventing cross-country matches from crowding out
 * the requested country when multiple countries are installed.
 */
export async function forwardGeocode(
  prisma: PrismaService,
  params: ForwardGeocodeParams,
) {
  const needle = params.query.trim().toLowerCase();
  if (needle.length === 0) {
    throw PublicApiError.badRequest(
      PublicErrorCode.MISSING_PARAMETER,
      '`q` est requis.',
      'q',
    );
  }

  const countryFilter = params.countryCode
    ? Prisma.sql`AND lower(COALESCE(lc.code, ac.code, c.code)) = lower(${params.countryCode})`
    : Prisma.empty;
  const langBoost = params.lang
    ? Prisma.sql`CASE WHEN g.lang = ${params.lang.toLowerCase()} THEN 0.05 ELSE 0 END`
    : Prisma.sql`0`;

  const rows = await prisma.$queryRaw<
    Array<{
      entityType: string;
      entityId: string;
      name: string;
      score: number;
      lat: number | null;
      lng: number | null;
      countryCode: string | null;
    }>
  >`
    SELECT g."entityType"::text AS "entityType",
           g."entityId",
           g.name,
           (similarity(g."nameNormalized", lower(immutable_unaccent(${needle}))) + ${langBoost}) AS score,
           CASE WHEN g."entityType" = 'LOCALITY'   THEN ST_Y(l.center::geometry)
                WHEN g."entityType" = 'ADMIN_AREA' THEN ST_Y(a.centroid::geometry)
                ELSE ST_Y(c.centroid::geometry) END AS lat,
           CASE WHEN g."entityType" = 'LOCALITY'   THEN ST_X(l.center::geometry)
                WHEN g."entityType" = 'ADMIN_AREA' THEN ST_X(a.centroid::geometry)
                ELSE ST_X(c.centroid::geometry) END AS lng,
           COALESCE(lc.code, ac.code, c.code) AS "countryCode"
      FROM geo_names g
      LEFT JOIN localities l  ON g."entityType" = 'LOCALITY'   AND l.id = g."entityId"
      LEFT JOIN countries  lc ON lc.id = l."countryId"
      LEFT JOIN admin_area a  ON g."entityType" = 'ADMIN_AREA' AND a.id = g."entityId"
      LEFT JOIN countries  ac ON ac.id = a."countryId"
      LEFT JOIN countries  c  ON g."entityType" = 'COUNTRY'    AND c.id = g."entityId"
     WHERE g."nameNormalized" % lower(immutable_unaccent(${needle}))
       AND COALESCE(lc.status, ac.status, c.status)::text = 'READY'
       ${countryFilter}
     ORDER BY score DESC
     LIMIT ${params.limit}
  `;

  return rows.map((r) => ({
    type: r.entityType.toLowerCase(),
    id: r.entityId,
    name: r.name,
    countryCode: r.countryCode,
    location:
      r.lat !== null && r.lng !== null
        ? { latitude: Number(r.lat), longitude: Number(r.lng) }
        : null,
    confidence: Math.min(1, Math.round(Number(r.score) * 100) / 100),
  }));
}
