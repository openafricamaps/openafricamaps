import { Injectable, Logger } from '@nestjs/common';
import { GeoJobType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  GeoJobLauncherService,
  type JobTrigger,
} from '../countries/geo-job-launcher.service';
import { GeoPipelineService } from '../geo-pipeline.service';
import { GeoJobLifecycleService } from './geo-job-lifecycle.service';
import { GeoJobQueueService } from './geo-job-queue.service';

/** Claims jobs and runs them to the end (success or failure). */
@Injectable()
export class GeoJobExecutorService {
  private readonly logger = new Logger(GeoJobExecutorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: GeoJobQueueService,
    private readonly lifecycle: GeoJobLifecycleService,
    private readonly pipeline: GeoPipelineService,
    private readonly launcher: GeoJobLauncherService,
  ) {}

  /** Runs the oldest PENDING job, if any (the worker's loop). */
  async runNext(): Promise<void> {
    const claimed = await this.queue.claimNext();
    if (claimed) await this.execute(claimed.id);
  }

  /**
   * Runs a given job now, in this process (`oam … --wait`). Returns false
   * when the job is no longer PENDING, e.g. a worker claimed it first.
   */
  async runNow(jobId: string): Promise<boolean> {
    const claimed = await this.prisma.$queryRaw<Array<{ id: string }>>`
      UPDATE "geo_jobs"
         SET "status" = 'RUNNING'::"GeoJobStatus", "startedAt" = NOW(), "updatedAt" = NOW()
       WHERE "id" = ${jobId} AND "status" = 'PENDING'::"GeoJobStatus"
      RETURNING "id"`;
    if (claimed.length === 0) return false;
    await this.execute(jobId);
    return true;
  }

  private async execute(jobId: string): Promise<void> {
    this.logger.log(`Job ${jobId} started.`);
    try {
      await this.pipeline.run(jobId);
      await this.lifecycle.complete(jobId);
      this.logger.log(`Job ${jobId} completed.`);
      await this.followUp(jobId);
    } catch (error) {
      await this.lifecycle.fail(jobId, error);
      this.logger.error(`Job ${jobId} failed: ${String(error)}`);
    }
  }

  /** A successful country import changes the road network: rebuild routing. */
  private async followUp(jobId: string): Promise<void> {
    const job = await this.prisma.geoJob.findUnique({
      where: { id: jobId },
      select: { type: true, trigger: true },
    });
    if (job?.type !== GeoJobType.IMPORT_COUNTRY) return;
    if (process.env.OAM_ROUTING_AFTER_IMPORT === 'false') return;
    try {
      await this.launcher.startRoutingRebuild(job.trigger as JobTrigger);
    } catch (error) {
      this.logger.error(`Routing rebuild not queued: ${String(error)}`);
    }
  }
}
