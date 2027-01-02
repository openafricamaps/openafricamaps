import type { PoolClient } from 'pg';
import { areaKey } from './admin-area.planner';
import type { AreaRow } from './boundary-file';
import { chunk, ltreeLabel } from './boundary-sql.util';

export async function rattacherParents(
  client: PoolClient,
  rows: AreaRow[],
  ids: Map<string, string>,
): Promise<void> {
  const paires = rows
    .filter((r) => r.parent)
    .map((r) => ({
      enfant: ids.get(areaKey(r.level, r.code)),
      parent: ids.get(areaKey(r.level - 1, r.parent!)),
    }))
    .filter((x): x is { enfant: string; parent: string } =>
      Boolean(x.enfant && x.parent),
    );

  for (const lot of chunk(paires, 500)) {
    const params: unknown[] = [];
    const valeurs = lot.map((x) => {
      const i = params.length;
      params.push(x.enfant, x.parent);
      return `($${i + 1}, $${i + 2})`;
    });
    await client.query(
      `UPDATE admin_area a
          SET "parentId" = v.parent, "updatedAt" = now()
         FROM (VALUES ${valeurs.join(',')}) AS v(enfant, parent)
        WHERE a.id = v.enfant`,
      params,
    );
  }
}

export async function reconstruirePaths(
  client: PoolClient,
  countryId: string,
  countryCode: string,
  profondeur: number,
): Promise<void> {
  const racine = ltreeLabel(countryCode.toLowerCase());

  await client.query(
    `UPDATE admin_area a
        SET path = ($2 || '.' || regexp_replace(a.slug, '[^a-z0-9]+', '_', 'g'))::ltree,
            "updatedAt" = now()
      WHERE a."countryId" = $1 AND a.level = 1`,
    [countryId, racine],
  );

  for (let level = 2; level <= profondeur; level++) {
    await client.query(
      `UPDATE admin_area a
          SET path = (p.path::text || '.' || regexp_replace(a.slug, '[^a-z0-9]+', '_', 'g'))::ltree,
              "updatedAt" = now()
         FROM admin_area p
        WHERE a."parentId" = p.id AND a."countryId" = $1 AND a.level = $2`,
      [countryId, level],
    );

    await client.query(
      `UPDATE admin_area a
          SET path = ($2 || '.' || regexp_replace(a.slug, '[^a-z0-9]+', '_', 'g'))::ltree,
              "updatedAt" = now()
        WHERE a."countryId" = $1 AND a.level = $3 AND a."parentId" IS NULL`,
      [countryId, racine, level],
    );
  }
}

/**
 * Resolves `parentId` from the position for the areas whose file does not
 * give the code of their parent.
 */
export async function attachParentsSpatially(
  client: PoolClient,
  countryId: string,
  profondeur: number,
): Promise<void> {
  for (let level = 2; level <= profondeur; level++) {
    await client.query(
      `UPDATE admin_area a
          SET "parentId" = (
            SELECT p.id
              FROM admin_area p
             WHERE p."countryId" = $1
               AND p.level = $2
               AND p.boundary IS NOT NULL
               AND a.centroid IS NOT NULL
               AND ST_Contains(p.boundary, a.centroid::geometry)
             ORDER BY p."areaKm2" ASC NULLS LAST
             LIMIT 1
          ),
          "updatedAt" = now()
        WHERE a."countryId" = $1 AND a.level = $3 AND a."parentId" IS NULL`,
      [countryId, level - 1, level],
    );
  }
}
