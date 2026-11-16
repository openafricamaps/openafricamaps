import { PrismaService } from '../../../prisma/prisma.service';
import { runTool } from '../../../tools/tool-runner';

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
  await log('Loading the extract into osm_staging (osm2pgsql)…');
  await runTool(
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
        data(extract),
      ],
    },
    (line) => void log(line),
  );
}
