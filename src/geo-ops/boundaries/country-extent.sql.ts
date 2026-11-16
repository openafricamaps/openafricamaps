import type { PoolClient } from 'pg';

/** Frontière nationale (ADM0) et point représentatif, si pas encore connus. */
export async function setNationalBoundary(
  client: PoolClient,
  countryId: string,
  multiPolygonGeoJson: string,
) {
  await client.query(
    `UPDATE countries
                     SET boundary = ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($2), 4326)),
                         centroid = ST_PointOnSurface(ST_SetSRID(ST_GeomFromGeoJSON($2), 4326))::geography
                     WHERE id = $1 AND boundary IS NULL`,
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
    `UPDATE countries SET centroid = (
                    SELECT ST_Centroid(ST_Union(a.boundary))::geography
                    FROM admin_area a WHERE a."countryId" = countries.id AND a.level = 1 AND a.boundary IS NOT NULL
                  )
                  WHERE countries.id = $1 AND countries.centroid IS NULL`,
    [countryId],
  );
}
