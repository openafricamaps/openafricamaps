import { Injectable } from '@nestjs/common';
import { GeoJobStatus, GeoJobType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { GeoJobQueueService } from '../jobs/geo-job-queue.service';
import type { StartableJobType } from '../jobs/job-steps';
import { findCountryOrFail } from './country.lookup';

export type JobTrigger = 'api' | 'cli' | 'schedule';

/**
 * Starts the jobs of a country. Re-running an import is the normal way to
 * update data: OpenStreetMap is the only source, every run rewrites the
 * country.
 */
@Injectable()
export class GeoJobLauncherService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: GeoJobQueueService,
  ) {}

  /** Imports the whole country. */
  async startImport(
    countryId: string,
    trigger: JobTrigger = 'api',
    options?: { skipFollowUps?: boolean },
  ) {
    const country = await findCountryOrFail(this.prisma, countryId);
    return this.queue.enqueue({
      type: GeoJobType.IMPORT_COUNTRY,
      countryId: country.id,
      trigger,
      ...(options?.skipFollowUps ? { params: { skipFollowUps: true } } : {}),
    });
  }

  /** Re-imports administrative boundaries only, even if they exist. */
  async startBoundaries(countryId: string, trigger: JobTrigger = 'api') {
    const country = await findCountryOrFail(this.prisma, countryId);
    return this.queue.enqueue({
      type: GeoJobType.IMPORT_COUNTRY,
      countryId: country.id,
      trigger,
      params: { boundariesOnly: true },
    });
  }

  /**
   * Rebuilds routing for all imported countries. A rebuild already PENDING is
   * returned as is: it will read the extracts as they are when it starts.
   */
  async startRoutingRebuild(trigger: JobTrigger = 'api') {
    return this.enqueueOnce(GeoJobType.REBUILD_ROUTING, trigger);
  }

  /** Rebuilds the basemap of all imported countries (same rule). */
  async startTilesBuild(trigger: JobTrigger = 'api') {
    return this.enqueueOnce(GeoJobType.BUILD_TILES, trigger);
  }

  /**
   * After another provider was chosen. Without an imported country there is
   * nothing to build: the first import does it.
   */
  async startMissingBasemap(): Promise<void> {
    const imported = await this.prisma.country.count({
      where: { status: { not: 'DISABLED' }, lastImportedAt: { not: null } },
    });
    if (imported > 0) await this.startTilesBuild();
  }

  /** Whether a basemap is waiting to be built, or being built. */
  async tilesBuildActive(): Promise<boolean> {
    const active = await this.prisma.geoJob.count({
      where: {
        type: GeoJobType.BUILD_TILES,
        status: { in: [GeoJobStatus.PENDING, GeoJobStatus.RUNNING] },
      },
    });
    return active > 0;
  }

  /** Queues an installation-wide job, unless one is already PENDING. */
  private async enqueueOnce(type: StartableJobType, trigger: JobTrigger) {
    const pending = await this.prisma.geoJob.findFirst({
      where: { type, status: GeoJobStatus.PENDING },
      orderBy: { createdAt: 'asc' },
    });
    if (pending) return pending;
    return this.queue.enqueue({ type, countryId: null, trigger });
  }
}
