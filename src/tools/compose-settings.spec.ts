import { readFileSync } from 'fs';
import { join } from 'path';
import { REMOVED_KEY_SETTINGS } from '../public-api/guards/env-api-keys';

const read = (file: string) =>
  readFileSync(join(__dirname, '../..', file), 'utf8');

/** Settings that only make sense outside Docker Compose. */
const NATIVE_ONLY = [
  'PORT',
  'NODE_ENV',
  'DATABASE_URL',
  'REDIS_URL',
  'OSRM_BASE_URL',
  'OSRM_MOTO_URL',
  'GEO_WORKER_ENABLED',
  'OAM_DATA_DIR',
  'OAM_TOOLS',
  'OAM_DOCKER_NETWORK',
  'OAM_DOCKER_DB_HOST',
  'REDIS_HOST',
  'OAM_OSMIUM_IMAGE',
  'OAM_OSM2PGSQL_IMAGE',
  'OAM_OSRM_IMAGE',
  'OAM_PLANETILER_IMAGE',
  'OAM_PMTILES_IMAGE',
  'OAM_OSRM_PROFILES_DIR',
];

describe('docker-compose.yml', () => {
  const compose = read('docker-compose.yml');

  it('passes every documented setting to a service', () => {
    const example = read('.env.example').matchAll(/^([A-Z_0-9]+)=/gm);
    const wiki = [
      ...read('docs/wiki/Installation.md').matchAll(/^\| (`[A-Z].*?) \|/gm),
    ].flatMap((row) => [...row[1].matchAll(/`([A-Z][A-Z_0-9]+)`/g)]);
    const settings = [
      ...new Set([...example, ...wiki].map((match) => match[1])),
    ];
    const ignored = settings.filter(
      (name) => !NATIVE_ONLY.includes(name) && !compose.includes(`\${${name}:`),
    );

    expect(settings.length).toBeGreaterThan(50);
    expect(ignored).toEqual([]);
  });

  it('still passes removed key settings, so that the API can refuse them', () => {
    const api = compose.slice(compose.indexOf('\n  api:'));
    for (const name of REMOVED_KEY_SETTINGS) {
      expect(api).toContain(`${name}: \${${name}:-}`);
    }
  });

  it('lets the API write segment speeds, and nothing else', () => {
    const api = compose.slice(compose.indexOf('\n  api:'));
    const mounts = [...api.matchAll(/^ {6}- \.\/data\/(\S+)$/gm)].map(
      (match) => match[1],
    );

    expect(mounts.filter((mount) => !mount.endsWith(':ro'))).toEqual([
      'traffic:/data/traffic',
    ]);
  });
});
