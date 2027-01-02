import type { PoolClient } from 'pg';
import {
  indexerNomsOfficiels,
  insererAlias,
  oublierNoms,
  reconstruireParts,
} from './admin-area.derived';
import {
  attachParentsSpatially,
  rattacherParents,
  reconstruirePaths,
} from './admin-area.hierarchy';
import { relinkToAreas } from './admin-area.links';
import { areaKey, planifier } from './admin-area.planner';
import { insererLot, majLot } from './admin-area.writer';
import type { Boundaries, LevelName } from './boundary-file';
import { BATCH_SIZE, chunk } from './boundary-sql.util';
import {
  checkInsideCountry,
  refreshCountryExtent,
  setNationalBoundary,
} from './country-extent.sql';

type Country = { id: string; code: string; name: string };

const OWN_SOURCE = 'Own file';

/**
 * Writes the administrative areas of a country, in one transaction: the areas
 * that left the file are removed, the others keep their identifier. Then come
 * what is made from them (parents, paths, names, parts, extent of the country)
 * and the area of each locality and place.
 */
export async function writeAdminAreas(
  client: PoolClient,
  country: Country,
  { about, outline, areas }: Boundaries,
): Promise<number> {
  await client.query('BEGIN');
  try {
    if (about.levels) await writeLevelNames(client, country.id, about.levels);
    const context = {
      countryId: country.id,
      countryCode: country.code,
      source: about.source ?? OWN_SOURCE,
      localTypes: await localTypesByLevel(client, country.id),
    };
    const plan = await planifier(client, country.id, areas);

    await oublierNoms(client, country.id);
    await client.query(`DELETE FROM admin_area WHERE id = ANY($1)`, [
      plan.aSupprimer,
    ]);
    for (const lot of chunk(plan.aCreer, BATCH_SIZE)) {
      await insererLot(client, context, lot);
    }
    for (const lot of chunk(plan.aMettreAJour, BATCH_SIZE)) {
      await majLot(client, context, lot);
    }

    // The next queries read the areas of the country: without this, PostgreSQL
    // believes that there are none, and South Africa took 18 minutes.
    await client.query('ANALYZE admin_area ("countryId")');

    if (!outline) await checkInsideCountry(client, country);

    const ids = await idsByKey(client, country.id);
    await rattacherParents(client, areas, ids);
    const profondeur = Math.max(...areas.map((area) => area.level));
    await attachParentsSpatially(client, country.id, profondeur);
    await reconstruirePaths(client, country.id, country.code, profondeur);

    await indexerNomsOfficiels(client, country.id);
    const alias = areas.flatMap(({ level, code, names }) =>
      names.map((n) => ({ areaId: ids.get(areaKey(level, code))!, ...n })),
    );
    for (const lot of chunk(alias, 200)) {
      await insererAlias(client, lot);
    }

    await reconstruireParts(client, country.id);
    if (outline) await setNationalBoundary(client, country.id, outline);
    await refreshCountryExtent(client, country.id);
    await client.query(
      `UPDATE countries SET "boundarySource" = $2 WHERE id = $1`,
      [country.id, about.attribution ?? null],
    );
    await relinkToAreas(client, country.id);
    await client.query('COMMIT');
    return areas.length;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function writeLevelNames(
  client: PoolClient,
  countryId: string,
  levels: Record<string, LevelName>,
): Promise<void> {
  await client.query(`DELETE FROM admin_level_labels WHERE "countryId" = $1`, [
    countryId,
  ]);
  for (const [level, { singular, plural }] of Object.entries(levels)) {
    await client.query(
      `INSERT INTO admin_level_labels
         ("countryId", level, "nameSingular", "namePlural")
       VALUES ($1, $2, $3, $4)`,
      [countryId, Number(level), singular, plural],
    );
  }
}

/** Libellés locaux des niveaux (« Région », « Cercle »…) configurés pour le pays. */
async function localTypesByLevel(client: PoolClient, countryId: string) {
  const { rows } = await client.query<{ level: number; nameSingular: string }>(
    `SELECT level, "nameSingular" FROM admin_level_labels WHERE "countryId" = $1`,
    [countryId],
  );
  return new Map(rows.map((l) => [l.level, l.nameSingular]));
}

async function idsByKey(client: PoolClient, countryId: string) {
  const { rows } = await client.query<{
    id: string;
    level: number;
    ref: string;
  }>(
    `SELECT id, level, "sourceRef" AS ref FROM admin_area
      WHERE "countryId" = $1`,
    [countryId],
  );
  return new Map(rows.map((r) => [areaKey(r.level, r.ref), r.id]));
}
