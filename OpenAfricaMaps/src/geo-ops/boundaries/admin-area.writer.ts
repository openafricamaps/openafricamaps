import type { PoolClient } from 'pg';
import type { AreaRow } from './boundary-file';
import { ltreeLabel } from './boundary-sql.util';

/** What the areas of an import have in common. */
export interface AreaContext {
  countryId: string;
  countryCode: string;
  source: string;
  /** Name of each level ("Région", "Cercle"…). */
  localTypes: Map<number, string>;
}

/** The outline, repaired when it crosses itself; once, whatever its uses. */
const OUTLINE = `CROSS JOIN LATERAL (
       SELECT ST_Multi(ST_CollectionExtract(
                ST_MakeValid(ST_GeomFromGeoJSON(v.geojson)), 3)) AS geom
       OFFSET 0) g`;

export async function insererLot(
  client: PoolClient,
  context: AreaContext,
  lot: Array<AreaRow & { slug: string }>,
): Promise<void> {
  const params: unknown[] = [context.countryId, context.source];
  const racine = ltreeLabel(context.countryCode.toLowerCase());
  const valeurs = lot.map((row) => {
    const i = params.length;
    params.push(
      row.level,
      row.localType ?? context.localTypes.get(row.level) ?? null,
      row.name,
      row.slug,
      `${racine}.${ltreeLabel(row.slug)}`,
      row.code,
      row.geojson,
    );
    return `($${i + 1}::int, $${i + 2}, $${i + 3}, $${i + 4}, $${i + 5}, $${i + 6}, $${i + 7}::text)`;
  });

  await client.query(
    `INSERT INTO admin_area
       (id, "countryId", "parentId", level, "localType", name, "nameNormalized",
        slug, path, code, boundary, centroid, "areaKm2", source, "sourceRef",
        "isActive", "createdAt", "updatedAt")
     SELECT gen_random_uuid()::text, $1, NULL, v.level, v.local_type, v.name,
            lower(immutable_unaccent(v.name)), v.slug, v.path::ltree, v.code,
            g.geom, ST_PointOnSurface(g.geom)::geography,
            ST_Area(g.geom::geography) / 1e6, $2, v.code, true, now(), now()
       FROM (VALUES ${valeurs.join(',')})
            AS v(level, local_type, name, slug, path, code, geojson)
       ${OUTLINE}`,
    params,
  );
}

export async function majLot(
  client: PoolClient,
  context: AreaContext,
  lot: Array<AreaRow & { id: string }>,
): Promise<void> {
  const params: unknown[] = [context.source];
  const valeurs = lot.map((row) => {
    const i = params.length;
    params.push(
      row.id,
      row.localType ?? context.localTypes.get(row.level) ?? null,
      row.name,
      row.geojson,
    );
    return `($${i + 1}, $${i + 2}, $${i + 3}, $${i + 4}::text)`;
  });

  // The parent is looked for again: the area may be in another one now.
  await client.query(
    `UPDATE admin_area a SET
       "parentId"       = NULL,
       "localType"      = v.local_type,
       name             = v.name,
       "nameNormalized" = lower(immutable_unaccent(v.name)),
       boundary         = v.geom,
       centroid         = ST_PointOnSurface(v.geom)::geography,
       "areaKm2"        = ST_Area(v.geom::geography) / 1e6,
       source           = $1,
       "updatedAt"      = now()
     FROM (SELECT v.id, v.local_type, v.name, g.geom
             FROM (VALUES ${valeurs.join(',')}) AS v(id, local_type, name, geojson)
             ${OUTLINE}) v
     WHERE a.id = v.id`,
    params,
  );
}
