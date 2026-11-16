import { PrismaClient } from '@prisma/client';

import { CountryBoundariesService } from '../../src/geo-ops/country-boundaries.service';
import { PbfPlacesEngine } from '../../src/geo-ops/engines/pbf-places.engine';
import { GeoJobsService } from '../../src/geo-ops/geo-jobs.service';
import { GeoPipelineService } from '../../src/geo-ops/geo-pipeline.service';
import { GeoJobLifecycleService } from '../../src/geo-ops/jobs/geo-job-lifecycle.service';
import { GeoJobLogService } from '../../src/geo-ops/jobs/geo-job-log.service';
import { GeoJobProgressService } from '../../src/geo-ops/jobs/geo-job-progress.service';
import type { JobStep } from '../../src/geo-ops/jobs/job-steps';
import type { PrismaService } from '../../src/prisma/prisma.service';

/**
 * Exécute un GeoJob DÉJÀ en file, tout de suite, dans ce processus — même
 * pipeline que le worker du serveur (`GeoJobRunner`), sans l'attendre.
 * Réclamation atomique (`AND status = 'PENDING'`) : si le serveur tourne en
 * parallèle et l'a pris, on s'efface.
 *
 * Renvoie `true` si le travail s'est terminé avec succès.
 */
export async function runGeoJobNow(
  prisma: PrismaClient,
  jobId: string,
): Promise<boolean> {
  const typed = prisma as unknown as PrismaService;
  const jobs = new GeoJobsService(typed);
  const lifecycle = new GeoJobLifecycleService(typed, jobs);
  const pipeline = new GeoPipelineService(
    typed,
    jobs,
    new GeoJobProgressService(typed),
    new GeoJobLogService(typed),
    new CountryBoundariesService(),
    new PbfPlacesEngine(typed),
  );

  const claimed = await prisma.$queryRaw<Array<{ id: string }>>`
    UPDATE "geo_jobs"
    SET "status" = 'RUNNING'::"GeoJobStatus", "startedAt" = NOW(), "updatedAt" = NOW()
    WHERE "id" = ${jobId} AND "status" = 'PENDING'::"GeoJobStatus"
    RETURNING "id"`;
  if (claimed.length === 0) {
    console.log(
      `Travail ${jobId} déjà réclamé par un autre worker — suivez GET /admin/geo/jobs/${jobId}.`,
    );
    return false;
  }

  const job = await jobs.findOne(jobId);
  console.log(`\n▶ ${job.type} (${jobId})`);
  const started = Date.now();
  try {
    await pipeline.run(jobId);
    await lifecycle.complete(jobId);
  } catch (error) {
    await lifecycle.fail(jobId, error);
  }

  const finished = await jobs.findOne(jobId);
  for (const step of (finished.steps as unknown as JobStep[]) ?? []) {
    const mark = {
      done: '✔',
      skipped: '–',
      failed: '✖',
      running: '…',
      pending: ' ',
    }[step.status];
    console.log(
      `  ${mark} ${step.label}${step.detail ? ` — ${step.detail}` : ''}`,
    );
  }
  console.log(
    `Statut : ${finished.status} (${Math.round((Date.now() - started) / 1000)} s)`,
  );
  if (finished.error) console.error(`❌ ${finished.error}`);
  return finished.status === 'COMPLETED';
}
