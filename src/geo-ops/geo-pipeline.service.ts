import { Injectable, Logger } from '@nestjs/common';
import { GeoJobType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CountryBoundariesService } from './country-boundaries.service';
import { PbfPlacesEngine } from './engines/pbf-places.engine';
import { GeoJobsService } from './geo-jobs.service';
import { GeoJobLogService } from './jobs/geo-job-log.service';
import { GeoJobProgressService } from './jobs/geo-job-progress.service';
import { assertJobTypeAvailable } from './jobs/job-type-availability';
import { countryCounts, type PipelineDeps } from './pipeline/pipeline.deps';
import { runRoutingRebuild } from './pipeline/routing.pipeline';
import { runTerritoryImport } from './pipeline/territory.pipeline';
import { runTilesBuild } from './pipeline/tiles.pipeline';

/**
 * Runs a job step by step. No OpenStreetMap logic lives here: the work belongs
 * to the engines. A step no engine can handle fails or is marked `skipped`
 * with a message, never `done`: an import that claims data it never touched
 * is worse than one that fails.
 */
@Injectable()
export class GeoPipelineService {
  private readonly deps: PipelineDeps;

  constructor(
    prisma: PrismaService,
    jobs: GeoJobsService,
    progress: GeoJobProgressService,
    logs: GeoJobLogService,
    boundaries: CountryBoundariesService,
    pbfPlacesEngine: PbfPlacesEngine,
  ) {
    this.deps = {
      prisma,
      jobs,
      progress,
      logs,
      boundaries,
      engines: [pbfPlacesEngine],
      logger: new Logger(GeoPipelineService.name),
    };
  }

  /** Runs a job claimed by the runner. */
  async run(jobId: string): Promise<void> {
    const job = await this.deps.jobs.findOne(jobId);
    if (job.type === GeoJobType.IMPORT_COUNTRY) {
      return runTerritoryImport(this.deps, jobId);
    }
    if (job.type === GeoJobType.REBUILD_ROUTING) {
      return runRoutingRebuild(this.deps, jobId);
    }
    if (job.type === GeoJobType.BUILD_TILES) {
      return runTilesBuild(this.deps, jobId);
    }
    // Declared but not implemented yet: refuse clearly.
    assertJobTypeAvailable(job.type);
    throw new Error(`Job type "${job.type}" has no implementation.`);
  }

  /** Row counts for the country statistics. */
  countryCounts(countryId: string): Promise<Record<string, number>> {
    return countryCounts(this.deps.prisma, countryId);
  }
}
