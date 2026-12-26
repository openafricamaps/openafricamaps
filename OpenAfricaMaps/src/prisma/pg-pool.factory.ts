import { readFileSync } from 'node:fs';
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

/**
 * Builds the `pg` TLS configuration.
 *
 * Certificate verification (`rejectUnauthorized: true`) is enforced by default
 * whenever SSL is enabled. Operators with self-signed certificates should pass
 * `DATABASE_SSL_CA` (inline PEM or file path) or `NODE_EXTRA_CA_CERTS`, and
 * only disable verification via explicit `DATABASE_SSL_INSECURE=true`.
 */
export function sslConfig(
  connectionString: string,
  env: NodeJS.ProcessEnv = process.env,
): PoolConfig['ssl'] {
  if (!requiresSsl(connectionString, env)) return undefined;

  const insecure =
    env.DATABASE_SSL_INSECURE?.trim().toLowerCase() === 'true' ||
    env.DATABASE_SSL_REJECT_UNAUTHORIZED?.trim().toLowerCase() === 'false';
  const rawCa = env.DATABASE_SSL_CA?.trim();
  const ca = rawCa
    ? rawCa.includes('BEGIN CERTIFICATE')
      ? rawCa
      : readFileSync(rawCa, 'utf8')
    : undefined;

  return {
    rejectUnauthorized: !insecure,
    ...(ca ? { ca } : {}),
  };
}

/** Configuration `pg.PoolConfig` partagée (PrismaPg, seeds, scripts). */
export function createPgPoolConfig(
  connectionString: string,
  options: Omit<PoolConfig, 'connectionString' | 'ssl'> = {},
): PoolConfig {
  return {
    ...options,
    connectionString,
    ssl: sslConfig(connectionString),
  };
}

/** Pool `pg` pour les requêtes SQL brutes (imports, boundaries). */
export function createPgPool(
  connectionString: string,
  options: Omit<PoolConfig, 'connectionString' | 'ssl'> = {},
): Pool {
  return new Pool(createPgPoolConfig(connectionString, options));
}
