import { execFileSync } from 'node:child_process';
import pg from 'pg';
import { TEST_DATABASE, testDatabaseUrl } from './database';

/** Une base neuve à chaque lancement, migrée comme en production. */
export default async function setup() {
  const url = testDatabaseUrl();
  const admin = new pg.Client({ connectionString: testDatabaseUrl('postgres'), connectionTimeoutMillis: 5000 });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error('PostgreSQL ne répond pas. Lancez « pnpm db:up ».', { cause: error });
  }
  await admin.query(`drop database if exists ${TEST_DATABASE} with (force)`);
  await admin.query(`create database ${TEST_DATABASE}`);
  await admin.end();
  execFileSync(process.execPath, ['scripts/migrate.mjs'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
}
