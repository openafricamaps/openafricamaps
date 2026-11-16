import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GeoPipelineService } from '../geo-pipeline.service';
import { GeoJobLifecycleService } from './geo-job-lifecycle.service';
import { GeoJobQueueService } from './geo-job-queue.service';

/** Réclame le prochain travail et l'exécute jusqu'à son terme (succès ou échec). */
@Injectable()
export class GeoJobExecutorService {
  private readonly logger = new Logger(GeoJobExecutorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: GeoJobQueueService,
    private readonly lifecycle: GeoJobLifecycleService,
    private readonly pipeline: GeoPipelineService,
  ) {}

  async runNext(): Promise<void> {
    const claimed = await this.queue.claimNext();
    if (!claimed) return;

    this.logger.log(`Travail ${claimed.id} réclamé.`);
    try {
      await this.pipeline.run(claimed.id);
      await this.lifecycle.complete(claimed.id);
      this.logger.log(`Travail ${claimed.id} terminé.`);
    } catch (error) {
      await this.lifecycle.fail(claimed.id, error);
    }
  }
}
