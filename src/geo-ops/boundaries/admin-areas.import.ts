import type { PoolClient } from 'pg';
import {
  indexerNomsOfficiels,
  insererAlias,
  reconstruireParts,
} from './admin-area.derived';
import {
  attachParentsSpatially,
  rattacherParents,
  reconstruirePaths,
} from './admin-area.hierarchy';
import { planifier } from './admin-area.planner';
import { insererLot, majLot } from './admin-area.writer';
import {
  BATCH_SIZE,
  type BoundarySource,
  chunk,
  SOURCE,
} from './boundary-sql.util';
import type { AreaRow } from './cod-ab.parser';

type Country = { id: string; code: string };

/**
 * Writes administrative areas atomically inside a transaction: removes areas
 * from other sources if switching providers, upserts by sourceRef, attaches
 * parents (by P-code then spatially), rebuilds ltree paths, aliases and
 * ST_Subdivide parts.
 */
export async function writeAdminAreas(
  client: PoolClient,
  country: Country,
  levels: Array<{ level: number; rows: AreaRow[] }>,
  source: BoundarySource = SOURCE,
): Promise<number> {
  const totalRows = levels.flatMap((n) => n.rows);
  if (totalRows.length === 0) return 0;

  await client.query('BEGIN');
  try {
    // Switching boundary sources (e.g. geoBoundaries -> COD-AB) replaces old source rows cleanly.
    await client.query(
      `DELETE FROM admin_area WHERE "countryId" = $1 AND source <> $2`,
      [country.id, source],
    );

    const localTypes = await localTypesByLevel(client, country.id);
    const plan = await planifier(client, country.id, totalRows, source);

    for (const lot of chunk(plan.aCreer, BATCH_SIZE)) {
      await insererLot(
        client,
        country.id,
        country.code,
        localTypes,
        lot,
        source,
      );
    }
    for (const lot of chunk(plan.aMettreAJour, BATCH_SIZE)) {
      await majLot(client, localTypes, lot);
    }

    const parPcode = await idsByRef(client, country.id, source);
    await rattacherParents(client, country.id, totalRows, parPcode);

    const profondeur = Math.max(...levels.map((n) => n.level));
    await attachParentsSpatially(client, country.id, profondeur);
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
    await indexerNomsOfficiels(client, country.id);
    for (const lot of chunk(alias, 200)) {
      await insererAlias(client, lot);
    }

    await reconstruireParts(client, country.id);
    await client.query('COMMIT');
    return plan.aCreer.length + plan.aMettreAJour.length;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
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

async function idsByRef(
  client: PoolClient,
  countryId: string,
  source: BoundarySource,
) {
  const { rows } = await client.query<{ sourceRef: string; id: string }>(
    `SELECT "sourceRef", id FROM admin_area
                 WHERE "countryId" = $1 AND source = $2 AND "sourceRef" IS NOT NULL`,
    [countryId, source],
  );
  return new Map<string, string>(
    rows.map((r) => [r.sourceRef, r.id] as [string, string]),
  );
}
