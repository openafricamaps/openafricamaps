import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate as run } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { DEFAULT_FARES } from '../domain/default-fares.js';
import { fares } from './schema.js';

/**
 * Met la base à jour et ajoute les tarifs de départ s'ils manquent : sans tarif,
 * aucun prix. Ceux réglés dans la console ne changent pas.
 */
export async function migrate(url: string): Promise<void> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('create extension if not exists postgis');
    // Deux serveurs qui démarrent ensemble ne migrent pas en même temps.
    await client.query('select pg_advisory_lock(420055)');
    const folder = fileURLToPath(new URL('../../drizzle', import.meta.url));
    const db = drizzle(client);
    await run(db, { migrationsFolder: folder });
    await db.insert(fares).values(DEFAULT_FARES).onConflictDoNothing();
  } finally {
    await client.end();
  }
}
