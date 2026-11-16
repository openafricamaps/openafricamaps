import type { PoolClient } from 'pg';
import { insererAlias, reconstruireParts } from './admin-area.derived';
import { rattacherParents, reconstruirePaths } from './admin-area.hierarchy';
import { planifier } from './admin-area.planner';
import { insererLot, majLot } from './admin-area.writer';
import { BATCH_SIZE, chunk, SOURCE } from './boundary-sql.util';
import type { AreaRow } from './cod-ab.parser';

type Country = { id: string; code: string };

/**
 * Écrit les aires COD-AB d'un pays : création / mise à jour par P-code,
 * rattachement des parents, chemins ltree, alias, parties subdivisées.
 * Renvoie le nombre d'aires créées ou mises à jour.
 */
export async function writeAdminAreas(
  client: PoolClient,
  country: Country,
  levels: Array<{ level: number; rows: AreaRow[] }>,
): Promise<number> {
  const totalRows = levels.flatMap((n) => n.rows);
  const localTypes = await localTypesByLevel(client, country.id);

  const plan = await planifier(client, country.id, totalRows);
  for (const lot of chunk(plan.aCreer, BATCH_SIZE)) {
    await insererLot(client, country.id, country.code, localTypes, lot);
  }
  for (const lot of chunk(plan.aMettreAJour, BATCH_SIZE)) {
    await majLot(client, localTypes, lot);
  }

  const parPcode = await idsByPcode(client, country.id);
  await rattacherParents(client, country.id, totalRows, parPcode);

  const profondeur = Math.max(...levels.map((n) => n.level));
  await reconstruirePaths(
    client,
    country.id,
    country.code,
    Math.max(profondeur, 4),
  );

  const alias = totalRows.flatMap((r) => {
    const id = parPcode.get(r.pcode);
    return id
      ? r.altNames.map((a) => ({ areaId: id, lang: a.lang, name: a.name }))
      : [];
  });
  for (const lot of chunk(alias, 200)) {
    await insererAlias(client, lot);
  }

  await reconstruireParts(client, country.id);
  return plan.aCreer.length + plan.aMettreAJour.length;
}

/** Libellés locaux des niveaux (« Région », « Cercle »…) configurés pour le pays. */
async function localTypesByLevel(client: PoolClient, countryId: string) {
  const { rows } = await client.query<{ level: number; nameSingular: string }>(
    `SELECT level, "nameSingular" FROM admin_level_labels WHERE "countryId" = $1`,
    [countryId],
  );
  return new Map<number, string | null>(
    rows.map((l) => [l.level, l.nameSingular] as [number, string | null]),
  );
}

async function idsByPcode(client: PoolClient, countryId: string) {
  const { rows } = await client.query<{ sourceRef: string; id: string }>(
    `SELECT "sourceRef", id FROM admin_area
                 WHERE "countryId" = $1 AND source = $2 AND "sourceRef" IS NOT NULL`,
    [countryId, SOURCE],
  );
  return new Map<string, string>(
    rows.map((r) => [r.sourceRef, r.id] as [string, string]),
  );
}
