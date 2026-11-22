import { Pool, type PoolConfig } from 'pg';

/** Base par défaut du développement local (docker-compose.yml, .env.example). */
export const LOCAL_DATABASE_URL =
  'postgresql://postgres:postgres@127.0.0.1:5433/oam?schema=public';

/**
 * Determines whether the PostgreSQL connection should use TLS/SSL.
 *
 * Self-hosted Docker Compose deployments run `NODE_ENV=production` against a
 * local `postgis/postgis` container without SSL, so `NODE_ENV=production` must
 * NEVER force SSL implicitly. SSL is enabled only when:
 *   - `DATABASE_SSL=true` is explicitly set, or
 *   - `sslmode=require|verify-ca|verify-full` is present in the URL, or
 *   - the host is a known managed cloud Postgres requiring TLS (Render, Supabase, Neon).
 *
 * Explicit `DATABASE_SSL=false` or `sslmode=disable` always wins.
 */
export function requiresSsl(
  connectionString: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const explicit = env.DATABASE_SSL?.trim().toLowerCase();
  if (explicit === 'false' || explicit === '0' || explicit === 'off') {
    return false;
  }
  if (explicit === 'true' || explicit === '1' || explicit === 'on') {
    return true;
  }
  const lower = connectionString.toLowerCase();
  if (lower.includes('sslmode=disable')) return false;
  return (
    lower.includes('sslmode=require') ||
    lower.includes('sslmode=verify-ca') ||
    lower.includes('sslmode=verify-full') ||
    lower.includes('render.com') ||
    lower.includes('supabase') ||
    lower.includes('neon.tech')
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
