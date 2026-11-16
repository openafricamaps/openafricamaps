import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import 'dotenv/config';

import { DATASET_CATALOG } from '../src/geo-ops/catalog/dataset-catalog';
import { GeoJobLauncherService } from '../src/geo-ops/countries/geo-job-launcher.service';
import { GeoJobsService } from '../src/geo-ops/geo-jobs.service';
import { GeoJobQueueService } from '../src/geo-ops/jobs/geo-job-queue.service';
import { createPgPool } from '../src/prisma/pg-pool.factory';
import type { PrismaService } from '../src/prisma/prisma.service';
import { runGeoJobNow } from './lib/geo-job-cli';

/**
 * ÉTAPE 1 — Territoire (IMPORT_COUNTRY), sans serveur HTTP : découpage
 * administratif (COD-AB), eau et verdure, villes, villages et quartiers,
 * pour le pays ENTIER. Même pipeline que `POST /admin/geo/countries/:id/import`.
 * Les routes sont l'étape 2 : `pnpm import:graph`.
 *
 * Usage :
 *   pnpm import:territory -- --country=SN                       # tout le territoire
 *   pnpm import:territory -- --country=ML --only=boundaries     # relancer le découpage (forcé)
 *   pnpm import:territory -- --country=ML --only=localities     # villes et quartiers seuls
 *   pnpm import:territory -- --country=ML --only=geography,localities
 *
 * Groupes : boundaries, geography, localities. Un pays qui a déjà de l'eau
 * ou de la verdure refuse `geography` : l'import initial ne réécrit pas une
 * base déjà construite.
 */

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('❌ DATABASE_URL non défini.');
  process.exit(1);
}
const pool = createPgPool(connectionString);
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const args = process.argv.slice(2);
const arg = (name: string) =>
  args
    .find((a) => a.startsWith(`--${name}=`))
    ?.split('=')[1]
    ?.trim();

async function main() {
  const code = (arg('country') ?? '').toUpperCase();
  if (!code) throw new Error('Pays requis : --country=<code ISO2>');
  const country = await prisma.country.findUnique({ where: { code } });
  if (!country) throw new Error(`Le pays « ${code} » n'existe pas en base.`);

  const groups =
    arg('only')
      ?.split(',')
      .map((g) => g.trim()) ?? [];
  const unknown = groups.filter(
    (g) => !DATASET_CATALOG.some((group) => group.key === g),
  );
  if (unknown.length > 0) {
    throw new Error(
      `Groupe(s) inconnu(s) : ${unknown.join(', ')} (boundaries, geography, localities)`,
    );
  }

  const typed = prisma as unknown as PrismaService;
  const jobs = new GeoJobsService(typed);
  const launcher = new GeoJobLauncherService(
    typed,
    new GeoJobQueueService(typed, jobs),
  );

  console.log(
    `🗺️  Territoire — ${country.name} · ${groups.length > 0 ? groups.join(', ') : 'tout'}`,
  );
  const job =
    groups.length === 1 && groups[0] === 'boundaries'
      ? await launcher.startBoundaries(country.id, 'cli')
      : await launcher.startImport(
          country.id,
          groups.length > 0
            ? DATASET_CATALOG.filter((g) => groups.includes(g.key)).flatMap(
                (g) => g.items.map((item) => item.key),
              )
            : undefined,
          'cli',
        );
  if (!(await runGeoJobNow(prisma, job.id))) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error('❌ Erreur :', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
