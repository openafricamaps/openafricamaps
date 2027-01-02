import type { PoolClient } from 'pg';

/** What keeps the identifier of its area, and the column of its point. */
const LINKED = [
  ['localities', 'center'],
  ['places', 'location'],
] as const;

/**
 * Attaches the localities and places of a country to its smallest areas again.
 * An area that was replaced took their link with it. `updatedAt` does not
 * move: the import reads it to find what left OpenStreetMap.
 */
export async function relinkToAreas(
  client: PoolClient,
  countryId: string,
): Promise<void> {
  for (const [table, point] of LINKED) {
    await client.query(
      // MATERIALIZED: otherwise the area is looked for again at each use of it.
      `WITH r AS MATERIALIZED (
         SELECT x.id,
                (SELECT a.id
                   FROM admin_area_parts p
                   JOIN admin_area a ON a.id = p."areaId"
                  WHERE p.geom && x.${point}::geometry
                    AND ST_Contains(p.geom, x.${point}::geometry)
                    AND a."countryId" = x."countryId"
                  ORDER BY a.level DESC
                  LIMIT 1) AS area
           FROM ${table} x
          WHERE x."countryId" = $1)
       UPDATE ${table} t SET "adminAreaId" = r.area
         FROM r
        WHERE t.id = r.id AND r.area IS NOT NULL
          AND t."adminAreaId" IS DISTINCT FROM r.area`,
      [countryId],
    );
  }
}
