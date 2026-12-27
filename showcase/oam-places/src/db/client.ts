import 'server-only';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from '@/lib/env';
import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

// En développement, un rechargement garde le même groupe de connexions.
const store = globalThis as { oamPlacesPool?: Pool };

let database: Database | undefined;

export function db(): Database {
  if (database) return database;
  store.oamPlacesPool ??= new Pool({
    connectionString: env().DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 5_000,
  });
  database = drizzle(store.oamPlacesPool, { schema });
  return database;
}
