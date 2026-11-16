import type { PrismaService } from '../../prisma/prisma.service';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';

export interface ForwardGeocodeParams {
  query: string;
  countryCode?: string;
  limit: number;
}

/**
 * Géocodage direct : recherche d'un nom de lieu géographique.
 *
 * Interroge `geo_names`, qui rassemble noms officiels, usuels, alias et
 * exonymes sous un unique index trigramme — « Segou », « Ségou » et
 * « Timbuktu » y trouvent tous leur cible, sans table de correspondance
 * codée en dur.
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
    WITH matches AS (
      SELECT g."entityType"::text AS "entityType",
             g."entityId",
             g.name,
             similarity(g."nameNormalized", lower(immutable_unaccent(${needle}))) AS score
      FROM geo_names g
      WHERE g."nameNormalized" % lower(immutable_unaccent(${needle}))
      ORDER BY score DESC
      LIMIT 50
    )
    SELECT m."entityType", m."entityId", m.name, m.score,
           CASE WHEN m."entityType" = 'LOCALITY'   THEN ST_Y(l.center::geometry)
                WHEN m."entityType" = 'ADMIN_AREA' THEN ST_Y(a.centroid::geometry)
                ELSE ST_Y(c.centroid::geometry) END AS lat,
           CASE WHEN m."entityType" = 'LOCALITY'   THEN ST_X(l.center::geometry)
                WHEN m."entityType" = 'ADMIN_AREA' THEN ST_X(a.centroid::geometry)
                ELSE ST_X(c.centroid::geometry) END AS lng,
           COALESCE(lc.code, ac.code, c.code) AS "countryCode"
    FROM matches m
    LEFT JOIN localities l  ON m."entityType" = 'LOCALITY'   AND l.id = m."entityId"
    LEFT JOIN countries  lc ON lc.id = l."countryId"
    LEFT JOIN admin_area a  ON m."entityType" = 'ADMIN_AREA' AND a.id = m."entityId"
    LEFT JOIN countries  ac ON ac.id = a."countryId"
    LEFT JOIN countries  c  ON m."entityType" = 'COUNTRY'    AND c.id = m."entityId"
    ORDER BY m.score DESC
    LIMIT ${params.limit}
  `;

  return rows
    .filter(
      (r) =>
        !params.countryCode ||
        (r.countryCode ?? '').toLowerCase() ===
          params.countryCode.toLowerCase(),
    )
    .map((r) => ({
      type: r.entityType.toLowerCase(),
      id: r.entityId,
      name: r.name,
      countryCode: r.countryCode,
      location:
        r.lat !== null && r.lng !== null
          ? { latitude: Number(r.lat), longitude: Number(r.lng) }
          : null,
      confidence: Math.round(Number(r.score) * 100) / 100,
    }));
}
