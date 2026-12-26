import type { PoolClient } from 'pg';

export interface BoundaryCountry {
  id: string;
  code: string;
  iso3: string | null;
  name: string;
  has_bbox: boolean;
}

export async function loadCountry(client: PoolClient, countryId: string) {
  const { rows } = await client.query<
    BoundaryCountry & { has_boundary: boolean }
  >(
    `SELECT id, code, iso3, name, (bbox IS NOT NULL) as has_bbox, (boundary IS NOT NULL) as has_boundary
       FROM countries WHERE id = $1 LIMIT 1`,
    [countryId],
  );
  if (!rows[0]) throw new Error(`Pays ${countryId} introuvable en base.`);
  return rows[0];
}

export async function countAreas(client: PoolClient, countryId: string) {
  const { rows } = await client.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM admin_area WHERE "countryId" = $1`,
    [countryId],
  );
  return Number(rows[0]?.n ?? 0);
}
