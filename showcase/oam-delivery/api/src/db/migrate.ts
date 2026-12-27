import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate as run } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { DEFAULT_TARIFFS } from '../domain/load.js';
import { tariffs } from './schema.js';

/** Met la base à jour, tarifs de départ compris. Sans effet si elle l'est déjà. */
export async function migrate(url: string): Promise<void> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('create extension if not exists postgis');
    // Deux serveurs qui démarrent ensemble ne migrent pas en même temps.
    await client.query('select pg_advisory_lock(430055)');
    const folder = fileURLToPath(new URL('../../drizzle', import.meta.url));
    const db = drizzle(client);
    await run(db, { migrationsFolder: folder });
    // Sans tarif, aucun prix : une base neuve reçoit ceux de départ, et l'équipe les change ensuite.
    await db.insert(tariffs).values(DEFAULT_TARIFFS).onConflictDoNothing();
  } finally {
    await client.end();
  }
}
