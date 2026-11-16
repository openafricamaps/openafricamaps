import { Injectable } from '@nestjs/common';
import { GeoJobType } from '@prisma/client';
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
  ) {
    const country = await findCountryOrFail(this.prisma, countryId);
    return this.queue.enqueue({
      type: GeoJobType.IMPORT_COUNTRY,
      countryId: country.id,
      datasets: validateDatasetSelection(datasets),
      trigger,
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
}
