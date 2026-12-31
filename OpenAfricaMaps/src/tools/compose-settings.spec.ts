import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { EDITABLE_SETTINGS } from '../settings/editable-settings';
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
  'OSRM_TRICYCLE_URL',
  'OSRM_TRUCK_URL',
  'OSRM_FOOT_URL',
  'OSRM_BIKE_URL',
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
  // Read by scripts/install.sh only.
  'OAM_BUILD_LOCAL',
];

const INSTALL_PAGE = read('docs/wiki/Installation.md');
const exampleSettings = [
  ...read('.env.example').matchAll(/^([A-Z_0-9]+)=/gm),
].map((match) => match[1]);
/** First column of the tables of settings. */
const wikiSettings = [...INSTALL_PAGE.matchAll(/^\| (`[A-Z].*?) \|/gm)].flatMap(
  (row) =>
    [...row[1].matchAll(/`([A-Z][A-Z_0-9]+)`/g)].map((match) => match[1]),
);

describe('.env.example', () => {
  it('stays short', () => {
    expect(exampleSettings.length).toBeLessThanOrEqual(15);
  });

  it('holds every line that scripts/install.sh fills with a secret', () => {
    const filled = [
      ...read('scripts/install.sh').matchAll(/^\s*\/\^([A-Z_]+)=\//gm),
    ].map((match) => match[1]);

    expect(filled.length).toBeGreaterThanOrEqual(6);
    expect(filled.filter((name) => !exampleSettings.includes(name))).toEqual(
      [],
    );
  });
});

describe('docs/wiki/Installation.md', () => {
  it('describes every setting of .env.example in its tables', () => {
    expect(
      exampleSettings.filter((name) => !wikiSettings.includes(name)),
    ).toEqual([]);
  });

  it('describes every setting the code reads', () => {
    const files = readdirSync(join(__dirname, '..'), { recursive: true })
      .map(String)
      .filter((file) => /(?<!\.spec)\.ts$/.test(file));
    const used = new Set([
      ...Object.keys(EDITABLE_SETTINGS),
      ...files.flatMap((file) =>
        [
          ...read(join('src', file)).matchAll(
            /\benv\.([A-Z][A-Z_0-9]+)|(?:\burl: |\bsetting\()'([A-Z][A-Z_0-9]+)'/g,
          ),
        ].map((match) => match[1] ?? match[2]),
      ),
    ]);

    expect(used.size).toBeGreaterThan(40);
    expect(
      [...used].filter(
        (name) =>
          !INSTALL_PAGE.includes(`\`${name}`) &&
          !(REMOVED_KEY_SETTINGS as readonly string[]).includes(name),
      ),
    ).toEqual([]);
  });
});

describe('docker-compose.yml', () => {
  const compose = read('docker-compose.yml');
  const production = read('docker-compose.prod.yml');

  it('passes every documented setting to a service', () => {
    const settings = [...new Set([...exampleSettings, ...wikiSettings])];
    const ignored = settings.filter(
      (name) =>
        !NATIVE_ONLY.includes(name) &&
        !`${compose}${production}`.includes(`\${${name}:`),
    );

    expect(settings.length).toBeGreaterThan(50);
    expect(ignored).toEqual([]);
  });

  it('refuses to start in production without the passwords', () => {
    for (const name of ['POSTGRES_PASSWORD', 'REDIS_PASSWORD']) {
      expect(production).toContain(`${name}: \${${name}:?`);
    }
    // An example value would be taken for a password that was chosen.
    expect(read('.env.example')).toMatch(/^POSTGRES_PASSWORD=$/m);
  });

  it('still passes removed key settings, so that the API can refuse them', () => {
    const api = compose.slice(compose.indexOf('\n  api:'));
    for (const name of REMOVED_KEY_SETTINGS) {
      expect(api).toContain(`${name}: \${${name}:-}`);
    }
  });

  it('gives the API the address of every routing engine, and the modes in use', () => {
    const api = compose.slice(compose.indexOf('\n  api:'));
    const engines = [...compose.matchAll(/^ {2}(osrm-\w+):$/gm)].map(
      (match) => match[1],
    );

    expect(engines).toHaveLength(6);
    for (const engine of engines) {
      expect(api).toMatch(
        new RegExp(`OSRM_\\w+_URL: http://${engine}:5000\\n`),
      );
    }
    expect(api).toContain('OAM_PROFILES: ${OAM_PROFILES:-car,moto}');
  });

  it('gives the API the data to read, never to write', () => {
    const api = compose.slice(compose.indexOf('\n  api:'));
    const mounts = [...api.matchAll(/^ {6}- \.\/data\/(\S+)$/gm)].map(
      (match) => match[1],
    );

    expect(mounts.filter((mount) => !mount.endsWith(':ro'))).toEqual([]);
  });
});
