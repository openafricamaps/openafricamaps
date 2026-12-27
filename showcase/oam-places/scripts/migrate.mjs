// Applique les migrations de `drizzle/`. Sans dépendance de développement,
// pour tourner aussi dans l'image Docker.
import { existsSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL manque : copiez .env.example en .env');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
  await pool.query('create extension if not exists postgis');
  await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
  console.log('Base à jour.');
} finally {
  await pool.end();
}
