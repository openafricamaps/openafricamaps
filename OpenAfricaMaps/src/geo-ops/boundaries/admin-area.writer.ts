import type { PoolClient } from 'pg';
import { type BoundarySource, ltreeLabel, SOURCE } from './boundary-sql.util';
import type { AreaRow } from './cod-ab.parser';

export async function insererLot(
  client: PoolClient,
  countryId: string,
  countryCode: string,
  localTypes: Map<number, string | null>,
  lot: Array<AreaRow & { slug: string }>,
  source: BoundarySource = SOURCE,
): Promise<void> {
  const params: unknown[] = [countryId, source];
  const valeurs = lot.map((row) => {
    const i = params.length;
    params.push(
      row.level,
      localTypes.get(row.level) ?? null,
      row.name,
      row.slug,
      `${ltreeLabel(countryCode.toLowerCase())}.${ltreeLabel(row.slug)}`,
      row.pcode,
      row.geojson,
      row.areaKm2,
    );
    return `(gen_random_uuid()::text, $1, NULL, $${i + 1}::int, $${i + 2}, $${i + 3},
             lower(immutable_unaccent($${i + 3})), $${i + 4}, $${i + 5}::ltree, $${i + 6},
             ST_CollectionExtract(ST_MakeValid(ST_GeomFromGeoJSON($${i + 7}::text)), 3),
             ST_PointOnSurface(ST_GeomFromGeoJSON($${i + 7}::text))::geography,
             $${i + 8}::float8, $2, $${i + 6}, true, now(), now())`;
  });

  await client.query(
    `INSERT INTO admin_area
       (id, "countryId", "parentId", level, "localType", name, "nameNormalized",
        slug, path, code, boundary, centroid, "areaKm2", source, "sourceRef",
        "isActive", "createdAt", "updatedAt")
     VALUES ${valeurs.join(',')}
     ON CONFLICT ("countryId", slug) DO NOTHING`,
    params,
  );
}

export async function majLot(
  client: PoolClient,
  localTypes: Map<number, string | null>,
  lot: Array<AreaRow & { id: string }>,
): Promise<void> {
  const params: unknown[] = [];
  const valeurs = lot.map((row) => {
    const i = params.length;
    params.push(
      row.id,
      row.level,
      localTypes.get(row.level) ?? null,
      row.name,
      row.pcode,
      row.geojson,
      row.areaKm2,
    );
    return `($${i + 1}, $${i + 2}::int, $${i + 3}, $${i + 4}, $${i + 5}, $${i + 6}::text, $${i + 7}::float8)`;
  });

  await client.query(
    `UPDATE admin_area a SET
       level            = v.level,
       "localType"      = v.local_type,
       name             = v.name,
       "nameNormalized" = lower(immutable_unaccent(v.name)),
       code             = v.pcode,
       boundary         = ST_CollectionExtract(ST_MakeValid(ST_GeomFromGeoJSON(v.geojson)), 3),
       centroid         = ST_PointOnSurface(ST_GeomFromGeoJSON(v.geojson))::geography,
       "areaKm2"        = v.area_km2,
       "updatedAt"      = now()
     FROM (VALUES ${valeurs.join(',')})
          AS v(id, level, local_type, name, pcode, geojson, area_km2)
     WHERE a.id = v.id`,
    params,
  );
}
