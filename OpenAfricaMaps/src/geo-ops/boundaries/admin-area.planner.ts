import type { PoolClient } from 'pg';
import { toSlug } from '../../common/utils/slug.util';
import type { AreaRow } from './boundary-file';

/** The same code can be used at two levels (Djibouti, Nigeria). */
export const areaKey = (level: number, code: string) => `${level}:${code}`;

export interface AreaPlan {
  aCreer: Array<AreaRow & { slug: string }>;
  aMettreAJour: Array<AreaRow & { id: string }>;
  /** Areas that are no longer in the file. */
  aSupprimer: string[];
}

/**
 * Compares the file with the areas in the database. An area that is still
 * there keeps its identifier and its slug, which the clients may have kept.
 */
export async function planifier(
  client: PoolClient,
  countryId: string,
  rows: AreaRow[],
): Promise<AreaPlan> {
  const { rows: existantes } = await client.query<{
    id: string;
    level: number;
    ref: string | null;
    slug: string;
  }>(
    `SELECT id, level, "sourceRef" AS ref, slug FROM admin_area
      WHERE "countryId" = $1`,
    [countryId],
  );
  const parCle = new Map(
    existantes.map((area) => [areaKey(area.level, area.ref ?? ''), area]),
  );

  const aMettreAJour: AreaPlan['aMettreAJour'] = [];
  const nouvelles: AreaRow[] = [];
  const gardees = new Set<string>();
  const pris = new Set<string>();
  for (const row of rows) {
    const dejaLa = parCle.get(areaKey(row.level, row.code));
    if (!dejaLa) {
      nouvelles.push(row);
      continue;
    }
    aMettreAJour.push({ ...row, id: dejaLa.id });
    gardees.add(dejaLa.id);
    pris.add(dejaLa.slug);
  }

  const aCreer = nouvelles.map((row) => {
    const base = toSlug(row.name, 100) || `adm${row.level}`;
    let slug = base;
    if (pris.has(slug)) slug = `${base}-adm${row.level}`;
    for (let n = 2; pris.has(slug); n++) slug = `${base}-adm${row.level}-${n}`;
    pris.add(slug);
    return { ...row, slug };
  });

  return {
    aCreer,
    aMettreAJour,
    aSupprimer: existantes
      .filter((area) => !gardees.has(area.id))
      .map((area) => area.id),
  };
}
