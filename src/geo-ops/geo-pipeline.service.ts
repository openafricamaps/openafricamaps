import { Injectable, Logger, Optional } from '@nestjs/common';
import { GeoJobType } from '@prisma/client';
import {
  COUNTRY_IMPORT_CACHE_PATTERNS,
  ROUTING_REBUILD_CACHE_PATTERNS,
  TILES_BUILD_CACHE_PATTERNS,
} from '../common/cache-keys';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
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
import { runTrafficRefresh } from './pipeline/traffic-refresh.pipeline';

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
    @Optional() private readonly redis?: RedisService,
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
      await runTerritoryImport(this.deps, jobId);
      await this.invalidateCache(COUNTRY_IMPORT_CACHE_PATTERNS, jobId);
      return;
    }
    if (job.type === GeoJobType.REBUILD_ROUTING) {
      await runRoutingRebuild(this.deps, jobId);
      await this.invalidateCache(ROUTING_REBUILD_CACHE_PATTERNS, jobId);
      return;
    }
    if (job.type === GeoJobType.REFRESH_TRAFFIC) {
      await runTrafficRefresh(this.deps, jobId);
      await this.invalidateCache(ROUTING_REBUILD_CACHE_PATTERNS, jobId);
      return;
    }
    if (job.type === GeoJobType.BUILD_TILES) {
      await runTilesBuild(this.deps, jobId);
      await this.invalidateCache(TILES_BUILD_CACHE_PATTERNS, jobId);
      return;
    }
    // Declared but not implemented yet: refuse clearly.
    assertJobTypeAvailable(job.type);
    throw new Error(`Job type "${job.type}" has no implementation.`);
  }

  private async invalidateCache(
    patterns: readonly string[],
    jobId: string,
  ): Promise<void> {
    if (!this.redis) return;
    try {
      const removed = await this.redis.delByPatterns(patterns);
      if (removed > 0) {
        await this.deps.logs.log(
          jobId,
          `Invalidated ${removed} cached Redis key(s).`,
          'info',
        );
      }
    } catch (error) {
      this.deps.logger.warn(
        `Cache invalidation skipped after job ${jobId}: ${String(error)}`,
      );
    }
  }

  /** Row counts for the country statistics. */
  countryCounts(countryId: string): Promise<Record<string, number>> {
    return countryCounts(this.deps.prisma, countryId);
  }
}
