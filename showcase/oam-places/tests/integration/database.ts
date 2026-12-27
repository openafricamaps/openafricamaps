import { existsSync } from 'node:fs';

/** Le nom de la base des tests, à côté de celle du développement. */
export const TEST_DATABASE = 'oam_places_test';

export function testDatabaseUrl(name = TEST_DATABASE): string {
  if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
  const base = process.env.DATABASE_URL ?? 'postgres://oam_places:oam_places@localhost:5541/oam_places'; // gitleaks:allow (base locale)
  const url = new URL(base);
  url.pathname = `/${name}`;
  return url.href;
}
