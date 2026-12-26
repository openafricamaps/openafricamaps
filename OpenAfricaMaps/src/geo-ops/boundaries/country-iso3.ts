import type { PoolClient } from 'pg';
import { resolveIso3 } from './iso-codes';

/** Code ISO3 du pays, déduit de l'ISO2 et enregistré s'il manquait. */
export async function ensureIso3(
  client: PoolClient,
  country: { id: string; code: string; iso3: string | null; name: string },
  log: (msg: string) => Promise<void>,
): Promise<string | null> {
  const known = country.iso3?.toUpperCase() ?? null;
  if (known) return known;

  const iso3 = resolveIso3(country.code);
  if (iso3) {
    await client.query(`UPDATE countries SET iso3 = $1 WHERE id = $2`, [
      iso3,
      country.id,
    ]);
    await log(
      `Attribution automatique du code ISO3 « ${iso3} » pour ${country.name} (${country.code}).`,
    );
  }
  return iso3;
}
