import type { PoolClient } from 'pg';

/** The outline of the country (ADM0), and a point inside it. */
export async function setNationalBoundary(
  client: PoolClient,
  countryId: string,
  multiPolygonGeoJson: string,
) {
  await client.query(
    `UPDATE countries
        SET boundary = g.geom,
            centroid = ST_PointOnSurface(g.geom)::geography
       FROM (SELECT ST_Multi(ST_CollectionExtract(
                      ST_MakeValid(ST_GeomFromGeoJSON($2::text)), 3)) AS geom) g
      WHERE countries.id = $1`,
    [countryId, multiPolygonGeoJson],
  );
}

/**
 * Emprise recalculée depuis les aires ; frontière (union des ADM1) et
 * centroïde seulement s'ils manquent encore.
 */
export async function refreshCountryExtent(
  client: PoolClient,
  countryId: string,
) {
  await client.query(
    `UPDATE countries SET bbox = (
                    SELECT ST_SetSRID(ST_Extent(a.boundary)::geometry, 4326)
                    FROM admin_area a WHERE a."countryId" = countries.id AND a.boundary IS NOT NULL
                  )
                  WHERE countries.id = $1`,
    [countryId],
  );
  await client.query(
    `UPDATE countries SET boundary = (
                    SELECT ST_Multi(ST_Union(a.boundary))
                    FROM admin_area a WHERE a."countryId" = countries.id AND a.level = 1 AND a.boundary IS NOT NULL
                  )
                  WHERE countries.id = $1 AND countries.boundary IS NULL`,
    [countryId],
  );
  await client.query(
    `UPDATE countries SET centroid = ST_PointOnSurface(boundary)::geography
      WHERE id = $1 AND centroid IS NULL`,
    [countryId],
  );
}

/** Refuses the file of another country, or latitudes before longitudes. */
export async function checkInsideCountry(
  client: PoolClient,
  country: { id: string; code: string; name: string },
) {
  const { rows } = await client.query<{ outside: number }>(
    `SELECT count(*) FILTER (
              WHERE NOT ST_Intersects(a.centroid::geometry, c.boundary))::float8
            / count(*) AS outside
       FROM admin_area a JOIN countries c ON c.id = a."countryId"
      WHERE c.id = $1 AND c.boundary IS NOT NULL`,
    [country.id],
  );
  if ((rows[0]?.outside ?? 0) > 0.5) {
    throw new Error(
      `These areas are not in ${country.name}. Is it the file of another country, or with the latitude before the longitude? To go back to ours: oam boundaries ${country.code.toLowerCase()} --reset`,
    );
  }
}
