import { rm } from 'fs/promises';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  dataPath,
  ensureDataArea,
  relativeDataPath,
} from '../../../tools/data-dir';
import { runTool } from '../../../tools/tool-runner';
import { STREET_CLASSES } from './staging-streets.import';

/**
 * What the imports read from `osm_staging`: localities, streets and OSM
 * boundaries. The rest of the extract, buildings first, is most of its weight.
 */
const STAGED = [
  'nwr/place',
  `w/highway=${STREET_CLASSES.join(',')}`,
  'wr/boundary=administrative',
];

const FILTERED_FILE = 'staging.osm.pbf';

/**
 * Loads an extract into the `osm_staging` schema with osm2pgsql
 * (default pgsql output, `--latlong --multi-geometry --hstore`).
 *
 * `--create` RECREATES the schema's tables on every run: safe because the
 * runner executes one job at a time.
 *
 * `--middle-schema` / `--output-pgsql-schema` are used rather than `--schema`
 * so that both osm2pgsql 1.8 (Debian bookworm, worker image) and 2.x accept
 * the command.
 */
export async function loadIntoStaging(
  prisma: PrismaService,
  /** Extract path relative to the data directory. */
  extract: string,
  log: (message: string) => Promise<void>,
): Promise<void> {
  await prisma.$executeRawUnsafe(
    'CREATE SCHEMA IF NOT EXISTS osm_staging; CREATE EXTENSION IF NOT EXISTS hstore;',
  );
  await ensureDataArea('tmp');
  const filtered = relativeDataPath('tmp', FILTERED_FILE);
  await log('Keeping the localities, streets and boundaries (osmium)…');
  await runTool({
    tool: 'osmium',
    args: ({ data }) => [
      'tags-filter',
      data(extract),
      ...STAGED,
      '-o',
      data(filtered),
      '--overwrite',
    ],
  });
  await log('Loading them into osm_staging (osm2pgsql)…');
  try {
    await load(filtered, log);
  } finally {
    await rm(dataPath('tmp', FILTERED_FILE), { force: true });
  }
}

function load(
  input: string,
  log: (message: string) => Promise<void>,
): Promise<void> {
  return runTool(
    {
      tool: 'osm2pgsql',
      usesDatabase: true,
      args: ({ data, db }) => [
        '--create',
        '--slim',
        '-H',
        db.host,
        '-P',
        db.port,
        '-U',
        db.user,
        '-d',
        db.database,
        '--middle-schema',
        'osm_staging',
        '--output-pgsql-schema',
        'osm_staging',
        '--hstore',
        '--multi-geometry',
        '--latlong',
        data(input),
      ],
    },
    (line) => void log(line),
  );
}
