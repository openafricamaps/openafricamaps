import type { Logger } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import type { CountryBoundariesService } from '../country-boundaries.service';
import type { CountryImportEngine } from '../engines/import-engine.types';
import type { GeoJobsService } from '../geo-jobs.service';
import type { GeoJobLogService } from '../jobs/geo-job-log.service';
import type { GeoJobProgressService } from '../jobs/geo-job-progress.service';

/** What every pipeline step needs (built by `GeoPipelineService`). */
export interface PipelineDeps {
  prisma: PrismaService;
  jobs: GeoJobsService;
  progress: GeoJobProgressService;
  logs: GeoJobLogService;
  boundaries: CountryBoundariesService;
  /** In order of preference: the first available engine that supports a dataset wins. */
  engines: CountryImportEngine[];
  logger: Logger;
}

/** Wraps a step: mark running, run, mark done or failed. */
export async function runStep(
  deps: PipelineDeps,
  jobId: string,
  key: string,
  body: () => Promise<string | undefined>,
): Promise<void> {
  await deps.progress.setStep(jobId, key, 'running');
  try {
    const detail = await body();
    await deps.progress.setStep(jobId, key, 'done', detail);
  } catch (error) {
    await deps.progress.setStep(jobId, key, 'failed', String(error));
    throw error;
  }
}

/** Row counts of a country, for its statistics. */
export async function countryCounts(
  prisma: PrismaService,
  countryId: string,
): Promise<Record<string, number>> {
  const [places, streets, adminAreas, localities] = await Promise.all([
    prisma.place.count({ where: { countryId } }),
    prisma.street.count({ where: { countryId } }),
    prisma.adminArea.count({ where: { countryId } }),
    prisma.locality.count({ where: { countryId } }),
  ]);
  return {
    places,
    streets,
    adminAreas,
    localities,
    total: places + streets + adminAreas + localities,
  };
}
