import type { PoolClient } from 'pg';
import { SUBDIVIDE_MAX_VERTICES } from './boundary-sql.util';

/** An area that is renamed or removed must not be found under its old name. */
export async function oublierNoms(
  client: PoolClient,
  countryId: string,
): Promise<void> {
  await client.query(
    `DELETE FROM geo_names
      WHERE "entityType" = 'ADMIN_AREA'
        AND "entityId" IN (SELECT id FROM admin_area WHERE "countryId" = $1)`,
    [countryId],
  );
}

/** Indexes the primary official names of all active admin areas of a country into `geo_names`. */
export async function indexerNomsOfficiels(
  client: PoolClient,
  countryId: string,
): Promise<void> {
  await client.query(
    `INSERT INTO geo_names
       (id, "entityType", "entityId", lang, name, "nameNormalized", kind, "isPreferred", "createdAt")
     SELECT gen_random_uuid()::text, 'ADMIN_AREA', a.id, COALESCE(c."defaultLocale", 'und'),
            a.name, a."nameNormalized", 'OFFICIAL', true, now()
       FROM admin_area a
       JOIN countries c ON c.id = a."countryId"
      WHERE a."countryId" = $1 AND a."isActive" = true AND btrim(a.name) <> ''
     ON CONFLICT ("entityType", "entityId", lang, name) DO NOTHING`,
    [countryId],
  );
}

/** Noms dans d'autres langues, enregistrés comme alias de recherche. */
export async function insererAlias(
  client: PoolClient,
  entrees: Array<{ areaId: string; lang: string; name: string }>,
): Promise<void> {
  const params: unknown[] = [];
  const valeurs = entrees.map((e) => {
    const i = params.length;
    params.push(e.areaId, e.lang, e.name);
    return `(gen_random_uuid()::text, 'ADMIN_AREA', $${i + 1}, $${i + 2}, $${i + 3},
             lower(immutable_unaccent($${i + 3})), 'ALIAS', false, now())`;
  });

  await client.query(
    `INSERT INTO geo_names
       (id, "entityType", "entityId", lang, name, "nameNormalized", kind, "isPreferred", "createdAt")
     VALUES ${valeurs.join(',')}
     ON CONFLICT ("entityType", "entityId", lang, name) DO NOTHING`,
    params,
  );
}

/** Découpe les limites en parties (ST_Subdivide) pour accélérer ST_Contains. */
export async function reconstruireParts(
  client: PoolClient,
  countryId: string,
): Promise<void> {
  await client.query(
    `DELETE FROM admin_area_parts
      WHERE "areaId" IN (SELECT id FROM admin_area WHERE "countryId" = $1)`,
    [countryId],
  );

  await client.query(
    `INSERT INTO admin_area_parts (id, "areaId", geom)
     SELECT gen_random_uuid()::text, a.id, (ST_Dump(sub.geom)).geom
       FROM admin_area a
       CROSS JOIN LATERAL ST_Subdivide(a.boundary, ${SUBDIVIDE_MAX_VERTICES}) AS sub(geom)
      WHERE a."countryId" = $1 AND a.boundary IS NOT NULL`,
    [countryId],
  );
}
