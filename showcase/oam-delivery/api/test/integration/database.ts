import pg from 'pg';

const BASE =
  process.env.TEST_DATABASE_URL ?? 'postgres://oam_delivery:oam_delivery@localhost:5543/oam_delivery_test';

/** Une base par processus de test : chaque test vide la sienne, sans gêner les autres. */
export function testDatabaseUrl(worker: string): string {
  const url = new URL(BASE);
  url.pathname += `_${worker}`;
  return url.toString();
}

/** Crée la base si elle manque, sur le même serveur. Une installation neuve n'en a aucune. */
export async function ensureDatabase(address: string): Promise<void> {
  const url = new URL(address);
  const name = decodeURIComponent(url.pathname.slice(1));
  // On ne crée pas une base depuis elle-même : `postgres` existe toujours.
  url.pathname = '/postgres';
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [name]);
    if (!rowCount) await client.query(`create database ${pg.escapeIdentifier(name)}`);
  } finally {
    await client.end();
  }
}
