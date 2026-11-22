import { Prisma } from '@prisma/client';
import {
  boundSearchQuery,
  escapeLikePattern,
} from '../../common/utils/sql-like.util';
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
 * Handles exact, prefix, trigram fuzzy AND space-collapsed matching (so e.g.
 * "kalabancoura" finds "Kalaban Coura" and "aci 2000" prioritizes the suburb
 * over POIs containing the string), filtering on `c.status = 'READY'` inside SQL
 * before `LIMIT` and deduplicating by `(entityType, entityId)`.
 */
export async function forwardGeocode(
  prisma: PrismaService,
  params: ForwardGeocodeParams,
) {
  const needle = boundSearchQuery(params.query).toLowerCase();
  if (needle.length === 0) {
    throw PublicApiError.badRequest(
      PublicErrorCode.MISSING_PARAMETER,
      '`q` est requis.',
      'q',
    );
  }

  const escapedNeedle = escapeLikePattern(needle);
  const collapsed = needle.replace(/[\s'-]+/g, '');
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
    WITH norm AS (
      SELECT lower(immutable_unaccent(${needle})) AS q,
             lower(immutable_unaccent(${escapedNeedle})) AS q_like,
             regexp_replace(lower(immutable_unaccent(${collapsed})), '[^a-z0-9]', '', 'g') AS qc
    ),
    scored AS (
      SELECT g."entityType"::text AS "entityType",
             g."entityId",
             g.name,
             (
               GREATEST(
                 similarity(g."nameNormalized", norm.q),
                 CASE
                   WHEN length(norm.qc) >= 4
                     AND regexp_replace(g."nameNormalized", '[^a-z0-9]', '', 'g') = norm.qc
                     THEN 1.0
                   WHEN length(norm.qc) >= 4
                     AND regexp_replace(g."nameNormalized", '[^a-z0-9]', '', 'g') LIKE norm.qc || '%'
                     THEN 0.92
                   ELSE 0
                 END
               )
               + CASE WHEN g."nameNormalized" = norm.q THEN 0.25
                      WHEN g."nameNormalized" LIKE norm.q_like || '%' ESCAPE '\' THEN 0.12
                      ELSE 0 END
               + CASE WHEN g."isPreferred" THEN 0.04 ELSE 0 END
               + ${langBoost}
             ) AS score,
             CASE WHEN g."entityType" = 'LOCALITY'   THEN ST_Y(l.center::geometry)
                  WHEN g."entityType" = 'ADMIN_AREA' THEN ST_Y(a.centroid::geometry)
                  ELSE ST_Y(c.centroid::geometry) END AS lat,
             CASE WHEN g."entityType" = 'LOCALITY'   THEN ST_X(l.center::geometry)
                  WHEN g."entityType" = 'ADMIN_AREA' THEN ST_X(a.centroid::geometry)
                  ELSE ST_X(c.centroid::geometry) END AS lng,
             COALESCE(lc.code, ac.code, c.code) AS "countryCode"
        FROM geo_names g
        CROSS JOIN norm
        LEFT JOIN localities l  ON g."entityType" = 'LOCALITY'   AND l.id = g."entityId"
        LEFT JOIN countries  lc ON lc.id = l."countryId"
        LEFT JOIN admin_area a  ON g."entityType" = 'ADMIN_AREA' AND a.id = g."entityId"
        LEFT JOIN countries  ac ON ac.id = a."countryId"
        LEFT JOIN countries  c  ON g."entityType" = 'COUNTRY'    AND c.id = g."entityId"
       WHERE COALESCE(lc.status, ac.status, c.status)::text = 'READY'
         ${countryFilter}
         AND (
           g."nameNormalized" % norm.q
           OR g."nameNormalized" LIKE norm.q_like || '%' ESCAPE '\'
           OR (
             length(norm.qc) >= 4
             AND regexp_replace(g."nameNormalized", '[^a-z0-9]', '', 'g') LIKE norm.qc || '%'
           )
         )
    ),
    deduped AS (
      SELECT DISTINCT ON ("entityType", "entityId")
             "entityType", "entityId", name, score, lat, lng, "countryCode"
        FROM scored
       ORDER BY "entityType", "entityId", score DESC
    )
    SELECT *
      FROM deduped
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
