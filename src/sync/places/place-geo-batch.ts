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
 * C'EST LE POINT CHAUD DE L'IMPORT. Chaque lieu demande deux jointures
 * spatiales — un point-in-polygon sur les aires administratives, un plus-proche
 * sur les localités. Les faire une par une coûtait deux allers-retours par lieu :
 * mesuré à neuf lieux par seconde, soit plus d'une heure pour les 34 727 objets
 * d'un extrait malien. Le traitement par lot ramène cela à une requête pour
 * deux cents lieux.
 *
 * L'ancien script d'import procédait déjà ainsi ; l'oublier en extrayant
 * l'écriture était une régression, pas une simplification.
 */
export async function resolveGeoBatch(
  db: SyncDb,
  points: Array<{ latitude: number; longitude: number }>,
): Promise<ResolvedGeo[]> {
  if (points.length === 0) return [];

  const values = Prisma.join(
    points.map(
      (p, index) =>
        Prisma.sql`(${index}::int, ${p.longitude}::float8, ${p.latitude}::float8)`,
    ),
  );

  const rows = await db.$queryRaw<
    Array<{
      idx: number;
      admin_area_id: string | null;
      locality_id: string | null;
    }>
  >`
    WITH pts (idx, lng, lat) AS (VALUES ${values})
    SELECT pts.idx,
      (SELECT a.id
         FROM admin_area_parts ap
         JOIN admin_area a ON a.id = ap."areaId"
        WHERE ap.geom && ST_SetSRID(ST_MakePoint(pts.lng, pts.lat), 4326)
          AND ST_Contains(ap.geom, ST_SetSRID(ST_MakePoint(pts.lng, pts.lat), 4326))
        ORDER BY a.level DESC LIMIT 1) AS admin_area_id,
      (SELECT l.id FROM localities l
        WHERE (l.boundary IS NOT NULL
               AND ST_Contains(l.boundary, ST_SetSRID(ST_MakePoint(pts.lng, pts.lat), 4326)))
           OR ST_DWithin(l.center,
                ST_SetSRID(ST_MakePoint(pts.lng, pts.lat), 4326)::geography, 3000)
        ORDER BY (l.boundary IS NOT NULL) DESC,
                 l.center <-> ST_SetSRID(ST_MakePoint(pts.lng, pts.lat), 4326)::geography
        LIMIT 1) AS locality_id
    FROM pts
  `;

  const byIndex = new Map(rows.map((r) => [Number(r.idx), r]));
  return points.map((_, index) => ({
    adminAreaId: byIndex.get(index)?.admin_area_id ?? null,
    localityId: byIndex.get(index)?.locality_id ?? null,
  }));
}
