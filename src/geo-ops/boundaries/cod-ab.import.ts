import type { Logger } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { writeAdminAreas } from './admin-areas.import';
import { downloadCodAb, parseLevels } from './cod-ab.archive';
import { toMultiPolygon } from './cod-ab.parser';
import type { BoundaryCountry } from './country-rows';
import {
  refreshCountryExtent,
  setNationalBoundary,
} from './country-extent.sql';
import type { ZipEntry } from './zip-reader';

type Log = (msg: string) => Promise<void>;

/** Import COD-AB ; `null` quand la source est indisponible ou vide. */
export async function importCodAb(
  client: PoolClient,
  country: BoundaryCountry,
  iso3: string,
  maxLevel: number,
  log: Log,
  logger: Logger,
): Promise<number | null> {
  await log(
    `Recherche des limites administratives officielles COD-AB pour ${country.name} (${iso3})...`,
  );
  const entries = await downloadCodAb(iso3, log);
  if (!entries) return null;

  await importAdm0(client, country, entries, log, logger);
  const levels = parseLevels(entries, maxLevel);
  if (levels.length === 0) return null;

  const total = levels.reduce((n, l) => n + l.rows.length, 0);
  await log(
    `Insertion des ${total} zones administratives (${levels.map((n) => `ADM${n.level}: ${n.rows.length}`).join(', ')})...`,
  );
  const count = await writeAdminAreas(client, country, levels, 'COD-AB');
  await refreshCountryExtent(client, country.id);
  await client.query(
    `UPDATE countries SET "boundarySource" = 'COD-AB' WHERE id = $1`,
    [country.id],
  );
  await log(
    `Succès COD-AB : ${count} zones administratives et emprise (bbox) enregistrées.`,
  );
  return count;
}

async function importAdm0(
  client: PoolClient,
  country: BoundaryCountry,
  entries: ZipEntry[],
  log: Log,
  logger: Logger,
) {
  const adm0 = entries.find((x) => /admin0\.geojson$/i.test(x.name));
  if (!adm0) return;
  try {
    const geo0 = JSON.parse(adm0.data.toString('utf8')) as {
      features?: Array<{ geometry?: unknown }>;
    };
    const geom0 = toMultiPolygon(geo0?.features?.[0]?.geometry);
    if (geom0) {
      await setNationalBoundary(client, country.id, JSON.stringify(geom0));
      await log(`Frontière nationale ADM0 enregistrée.`);
    }
  } catch (e) {
    logger.warn(`Erreur parsing ADM0 pour ${country.name}: ${String(e)}`);
  }
}
