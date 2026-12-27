import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export function openDatabase(url: string): { db: Database; pool: pg.Pool } {
  const pool = new pg.Pool({ connectionString: url, max: 12 });
  // Sans cela, une base redémarrée arrête le serveur.
  pool.on('error', (error) => console.error('PostgreSQL :', error.message));
  return { db: drizzle(pool, { schema }), pool };
}

/** Code d'une erreur de PostgreSQL, que Drizzle range dans `cause`. */
export function violated(error: unknown): string | null {
  const cause = (error as { cause?: unknown }).cause ?? error;
  const { code, constraint } = cause as { code?: string; constraint?: string };
  return code === '23505' ? (constraint ?? 'unique') : null;
}
