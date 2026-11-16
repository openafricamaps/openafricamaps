import { resolve as resolvePath } from 'path';
import { PrismaService } from '../../../prisma/prisma.service';
import { ensureExtract, OSM_CACHE_DIR } from '../../../sync/pbf/extract';
import { OSM2PGSQL_IMAGE } from '../docker-availability';
import type { ImportContext } from '../import-engine.types';
import {
  credentialsFromDatabaseUrl,
  DB_INTERNAL_HOST,
  DB_INTERNAL_PORT,
  DOCKER_NETWORK,
  runDocker,
} from './docker-process';

/**
 * Charge l'extrait dans le schéma `osm_staging` (`osm2pgsql --create`, qui le
 * RECRÉE à chaque exécution — sans risque tant que les imports sont sérialisés).
 */
async function loadExtractIntoStaging(
  hostCacheDir: string,
  extractFileName: string,
  log: (message: string) => Promise<void>,
): Promise<void> {
  const { user, password, database } = credentialsFromDatabaseUrl();

  await log('Chargement de l’extrait dans osm_staging (osm2pgsql)…');
  await runDocker(
    [
      'run',
      '--rm',
      '--network',
      DOCKER_NETWORK,
      '-e',
      `PGPASSWORD=${password}`,
      '-v',
      `${hostCacheDir}:/data`,
      OSM2PGSQL_IMAGE,
      'osm2pgsql',
      '--create',
      '--slim',
      '-H',
      DB_INTERNAL_HOST,
      '-P',
      DB_INTERNAL_PORT,
      '-U',
      user,
      '-d',
      database,
      '--schema',
      'osm_staging',
      '--hstore',
      '--multi-geometry',
      '--latlong',
      `/data/${extractFileName}`,
    ],
    (message) => void log(message),
  );
}

/**
 * Charge un fichier `.osm.pbf` DU CACHE (`.osm-cache/<fichier>`) dans
 * `osm_staging` — extrait national ou zone déjà découpée par osmium.
 */
export async function loadIntoStaging(
  prisma: PrismaService,
  extractFileName: string,
  log: (message: string) => Promise<void>,
): Promise<void> {
  await prisma.$executeRawUnsafe(
    'CREATE SCHEMA IF NOT EXISTS osm_staging; CREATE EXTENSION IF NOT EXISTS hstore;',
  );
  const hostCacheDir = resolvePath(process.cwd(), OSM_CACHE_DIR).replace(
    /\\/g,
    '/',
  );
  await loadExtractIntoStaging(hostCacheDir, extractFileName, log);
}

/** Schéma d'accueil, extrait national (téléchargé au besoin), chargement osm2pgsql. */
export async function prepareStaging(
  prisma: PrismaService,
  context: ImportContext,
): Promise<void> {
  await context.log("Import eau/verdure — préparation du schéma d'accueil.");
  const extractPath = await ensureExtract(
    context.countryCode,
    undefined,
    (message) => void context.log(message),
  );
  await loadIntoStaging(prisma, extractPath.split(/[\\/]/).pop()!, (m) =>
    context.log(m),
  );
}
