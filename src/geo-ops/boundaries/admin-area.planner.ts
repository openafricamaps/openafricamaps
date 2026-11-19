import type { PoolClient } from 'pg';
import { toSlug } from '../../common/utils/slug.util';
import { type BoundarySource, SOURCE } from './boundary-sql.util';
import type { AreaRow } from './cod-ab.parser';

/** Sépare les aires à créer (slug libre attribué) de celles déjà importées (par sourceRef). */
export async function planifier(
  client: PoolClient,
  countryId: string,
  rows: AreaRow[],
  source: BoundarySource = SOURCE,
): Promise<{
  aCreer: Array<AreaRow & { slug: string }>;
  aMettreAJour: Array<AreaRow & { id: string }>;
}> {
  const { rows: existantes } = await client.query<{
    sourceRef: string;
    id: string;
  }>(
    `SELECT "sourceRef", id FROM admin_area
     WHERE "countryId" = $1 AND source = $2 AND "sourceRef" IS NOT NULL`,
    [countryId, source],
  );
  const parPcode = new Map<string, string>(
    existantes.map((r) => [r.sourceRef, r.id] as [string, string]),
  );

  const { rows: slugsPris } = await client.query<{ slug: string }>(
    `SELECT slug FROM admin_area WHERE "countryId" = $1`,
    [countryId],
  );
  const pris = new Set(slugsPris.map((r) => r.slug));

  const aCreer: Array<AreaRow & { slug: string }> = [];
  const aMettreAJour: Array<AreaRow & { id: string }> = [];

  for (const row of rows) {
    const dejaLa = parPcode.get(row.pcode);
    if (dejaLa) {
      aMettreAJour.push({ ...row, id: dejaLa });
      continue;
    }

    const base = toSlug(row.name, 100) || `adm${row.level}`;
    let slug = base;
    if (pris.has(slug)) slug = `${base}-adm${row.level}`;
    for (let n = 2; pris.has(slug); n++) slug = `${base}-adm${row.level}-${n}`;

    pris.add(slug);
    aCreer.push({ ...row, slug });
  }

  return { aCreer, aMettreAJour };
}
