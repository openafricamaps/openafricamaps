import pg from 'pg';

/** La base des tests, à part : chaque test la vide. */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://oam_ride:oam_ride@localhost:5542/oam_ride_test';

/** Crée la base des tests si elle manque, sur le même serveur. */
export default async function createTestDatabase(): Promise<void> {
  const url = new URL(TEST_DATABASE_URL);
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
