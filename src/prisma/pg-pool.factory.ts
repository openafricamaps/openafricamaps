import { Pool, type PoolConfig } from 'pg';

/** Base par défaut du développement local (docker-compose.yml, .env.example). */
export const LOCAL_DATABASE_URL =
  'postgresql://postgres:postgres@127.0.0.1:5433/oam?schema=public';

/**
 * Une base hébergée (Render, Supabase, Neon…) impose SSL ; une base locale
 * ne le supporte pas.
 */
export function requiresSsl(connectionString: string): boolean {
  return (
    connectionString.includes('render.com') ||
    connectionString.includes('sslmode=require') ||
    connectionString.includes('supabase') ||
    connectionString.includes('neon') ||
    process.env.NODE_ENV === 'production'
  );
}

/** Pool `pg` pour l'adaptateur Prisma 7 (application, seeds, scripts). */
export function createPgPool(
  connectionString: string,
  options: Omit<PoolConfig, 'connectionString' | 'ssl'> = {},
): Pool {
  return new Pool({
    ...options,
    connectionString,
    ssl: requiresSsl(connectionString)
      ? { rejectUnauthorized: false }
      : undefined,
  });
}
