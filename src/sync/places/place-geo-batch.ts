import { Prisma } from '@prisma/client';
import { type SyncDb } from '../sync-db';

/** Rattachement géographique d'un point, résolu par PostGIS. */
export interface ResolvedGeo {
  adminAreaId: string | null;
  localityId: string | null;
}

/**
 * Résout le rattachement géographique de TOUT UN LOT, en une requête.
 *
 * Utilise l'index GiST sur `admin_area_parts.geom` (polygones subdivisés ≤ 256
 * sommets) et les index GiST séparés `localities_boundary_gist` /
 * `localities_center_gist` (sans `OR` qui empêchait l'usage de l'index).
 */
export async function resolveGeoBatch(
  db: SyncDb,
  points: Array<{ latitude: number; longitude: number }>,
  countryId?: string,
): Promise<ResolvedGeo[]> {
  if (points.length === 0) return [];

  const values = Prisma.join(
    points.map(
      (p, index) =>
        Prisma.sql`(${index}::int, ${p.longitude}::float8, ${p.latitude}::float8)`,
    ),
  );

  const areaCountryFilter = countryId
    ? Prisma.sql`AND a."countryId" = ${countryId}`
    : Prisma.empty;
  const locCountryFilter = countryId
    ? Prisma.sql`AND l."countryId" = ${countryId}`
    : Prisma.empty;

  const rows = await db.$queryRaw<
    Array<{
      idx: number;
      admin_area_id: string | null;
      locality_id: string | null;
    }>
  >`
    WITH pts AS (
      SELECT idx,
             ST_SetSRID(ST_MakePoint(lng, lat), 4326) AS g,
             ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography AS geog
        FROM (VALUES ${values}) AS v(idx, lng, lat)
    )
    SELECT pts.idx,
      (SELECT a.id
         FROM admin_area_parts ap
         JOIN admin_area a ON a.id = ap."areaId"
        WHERE ap.geom && pts.g
          AND ST_Contains(ap.geom, pts.g)
          ${areaCountryFilter}
        ORDER BY a.level DESC LIMIT 1) AS admin_area_id,
      COALESCE(
        (SELECT l.id
           FROM localities l
          WHERE l.boundary IS NOT NULL
            AND l."isActive" = true
            ${locCountryFilter}
            AND l.boundary && pts.g
            AND ST_Covers(l.boundary, pts.g)
          ORDER BY (l.source = 'OSM') DESC, l.center <-> pts.geog
          LIMIT 1),
        (SELECT l.id
           FROM localities l
          WHERE l."isActive" = true
            ${locCountryFilter}
            AND ST_DWithin(l.center, pts.geog, 3000)
          ORDER BY l.center <-> pts.geog
          LIMIT 1)
      ) AS locality_id
    FROM pts
  `;

  const byIndex = new Map(rows.map((r) => [Number(r.idx), r]));
  return points.map((_, index) => ({
    adminAreaId: byIndex.get(index)?.admin_area_id ?? null,
    localityId: byIndex.get(index)?.locality_id ?? null,
  }));
}
