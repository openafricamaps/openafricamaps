import { Injectable } from '@nestjs/common';
import { GeoJobStatus, GeoJobType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { BOUNDARY_DATASETS } from '../catalog/territory.datasets';
import { validateDatasetSelection } from '../catalog/dataset-selection';
import { GeoJobQueueService } from '../jobs/geo-job-queue.service';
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

  async startImport(
    countryId: string,
    datasets: string[] | undefined,
    trigger: JobTrigger = 'api',
    options?: { skipFollowUps?: boolean },
  ) {
    const country = await findCountryOrFail(this.prisma, countryId);
    return this.queue.enqueue({
      type: GeoJobType.IMPORT_COUNTRY,
      countryId: country.id,
      datasets: validateDatasetSelection(datasets),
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
      datasets: BOUNDARY_DATASETS.items.map((item) => item.key),
      trigger,
      params: { forceBoundaries: true },
    });
  }

  /**
   * Rebuilds routing for all imported countries. A rebuild already PENDING is
   * returned as is: it will read the extracts as they are when it starts.
   */
  async startRoutingRebuild(trigger: JobTrigger = 'api') {
    return this.enqueueOnce(GeoJobType.REBUILD_ROUTING, trigger);
  }

  /** Applies the uploaded segment speeds to the datasets in service (same rule). */
  async startTrafficRefresh(trigger: JobTrigger = 'api') {
    return this.enqueueOnce(GeoJobType.REFRESH_TRAFFIC, trigger);
  }

  /** Rebuilds the basemap of all imported countries (same rule). */
  async startTilesBuild(trigger: JobTrigger = 'api') {
    return this.enqueueOnce(GeoJobType.BUILD_TILES, trigger);
  }

  /** Queues an installation-wide job, unless one is already PENDING. */
  private async enqueueOnce(type: GeoJobType, trigger: JobTrigger) {
    const pending = await this.prisma.geoJob.findFirst({
      where: { type, status: GeoJobStatus.PENDING },
      orderBy: { createdAt: 'asc' },
    });
    if (pending) return pending;
    return this.queue.enqueue({ type, countryId: null, trigger });
  }
}
