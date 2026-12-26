import { PrismaService } from '../../../prisma/prisma.service';

/**
 * Generates clipped Voronoi polygons for active urban localities
 * (NEIGHBOURHOOD, QUARTER, SUBURB) that lack an explicit OSM boundary.
 *
 * Cells are clipped to a 2.5 km radius around each locality centroid and to
 * the national ADM0 boundary (when available), so reverse geocoding assigns
 * a point to its true nearest neighbourhood partition without sprawling into
 * uninhabited rural space. Existing OSM-sourced boundaries are never overwritten.
 */
export async function buildLocalityVoronoi(
  prisma: PrismaService,
  countryId: string,
): Promise<number> {
  const [{ count }] = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*) AS count
      FROM localities
     WHERE "countryId" = ${countryId}
       AND "isActive" = true
       AND kind IN ('NEIGHBOURHOOD', 'QUARTER', 'SUBURB')
  `;

  if (Number(count) < 2) return 0;

  return prisma.$executeRaw`
    WITH urban AS (
      SELECT id, center::geometry AS pt
        FROM localities
       WHERE "countryId" = ${countryId}
         AND "isActive" = true
         AND kind IN ('NEIGHBOURHOOD', 'QUARTER', 'SUBURB')
    ),
    voronoi AS (
      SELECT (ST_Dump(ST_VoronoiPolygons(ST_Collect(pt)))).geom AS cell
        FROM urban
    ),
    matched AS (
      SELECT u.id,
             ST_Intersection(
               v.cell,
               ST_Buffer(u.pt::geography, 2500)::geometry
             ) AS clipped
        FROM urban u
        JOIN voronoi v ON ST_Contains(v.cell, u.pt)
    ),
    country_clipped AS (
      SELECT m.id,
             CASE WHEN c.boundary IS NOT NULL
                  THEN ST_Intersection(m.clipped, c.boundary)
                  ELSE m.clipped
             END AS geom
        FROM matched m
        JOIN countries c ON c.id = ${countryId}
    )
    UPDATE localities l
       SET boundary = ST_CollectionExtract(ST_MakeValid(cc.geom), 3),
           source = CASE WHEN l.source = 'OSM' THEN 'DERIVED_VORONOI' ELSE l.source END,
           "updatedAt" = now()
      FROM country_clipped cc
     WHERE l.id = cc.id
       AND (l.boundary IS NULL OR l.source = 'DERIVED_VORONOI')
       AND NOT ST_IsEmpty(cc.geom)
  `;
}
