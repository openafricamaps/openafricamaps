import { Injectable, Logger } from '@nestjs/common';
import { GeoJobType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  GeoJobLauncherService,
  type JobTrigger,
} from '../countries/geo-job-launcher.service';
import { GeoPipelineService } from '../geo-pipeline.service';
import { GeoJobLifecycleService } from './geo-job-lifecycle.service';
import {
  GEO_JOB_CLAIM_LOCK_KEY,
  GeoJobQueueService,
} from './geo-job-queue.service';
import {
  GeoJobRecoveryService,
  HEARTBEAT_MS,
  INTERRUPTED,
} from './geo-job-recovery.service';
import { setting } from '../../settings/runtime-settings';
import { SettingsService } from '../../settings/settings.service';

/** Claims jobs and runs them to the end (success or failure). */
@Injectable()
export class GeoJobExecutorService {
  private readonly logger = new Logger(GeoJobExecutorService.name);

  private running: string | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly recovery: GeoJobRecoveryService,
    private readonly queue: GeoJobQueueService,
    private readonly lifecycle: GeoJobLifecycleService,
    private readonly pipeline: GeoPipelineService,
    private readonly launcher: GeoJobLauncherService,
    private readonly settings: SettingsService,
  ) {}

  /** Runs the oldest PENDING job, if any (the worker's loop). */
  async runNext(): Promise<void> {
    const claimed = await this.queue.claimNext();
    if (claimed) await this.execute(claimed.id);
  }

  /**
   * Runs a given job now, in this process (`oam … --wait`). Returns false
   * when the job is no longer PENDING or another job is already RUNNING
   * (the caller then waits for the background worker to run it in turn).
   */
  async runNow(jobId: string): Promise<boolean> {
    const claimed = await this.prisma.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(${GEO_JOB_CLAIM_LOCK_KEY}::bigint) AS locked
      `;
      if (!lock[0]?.locked) return false;

      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        UPDATE "geo_jobs"
           SET "status" = 'RUNNING'::"GeoJobStatus", "startedAt" = NOW(), "updatedAt" = NOW()
         WHERE "id" = ${jobId}
           AND "status" = 'PENDING'::"GeoJobStatus"
           AND NOT EXISTS (
             SELECT 1 FROM "geo_jobs" WHERE "status" = 'RUNNING'::"GeoJobStatus"
           )
        RETURNING "id"`;
      return rows.length > 0;
    });
    if (!claimed) return false;
    await this.execute(jobId);
    return true;
  }

  private async execute(jobId: string): Promise<void> {
    this.logger.log(`Job ${jobId} started.`);
    this.running = jobId;
    const heartbeat = setInterval(
      () => void this.recovery.beat(jobId).catch(() => undefined),
      HEARTBEAT_MS,
    );
    // The job may follow, by a few seconds, a change made in the administration.
    await this.settings.refresh();
    try {
      await this.pipeline.run(jobId);
      await this.lifecycle.complete(jobId);
      this.logger.log(`Job ${jobId} completed.`);
      await this.followUp(jobId);
    } catch (error) {
      await this.lifecycle.fail(jobId, error);
      this.logger.error(`Job ${jobId} failed: ${String(error)}`);
    } finally {
      clearInterval(heartbeat);
      this.running = null;
    }
  }

  /** The service stops: the job it runs must not hold the queue. */
  async interrupt(): Promise<void> {
    if (this.running) await this.lifecycle.fail(this.running, INTERRUPTED);
  }

  /**
   * A successful country import changes the road network and the map:
   * rebuild routing and the basemap (each can be turned off). Boundaries alone
   * change neither.
   */
  private async followUp(jobId: string): Promise<void> {
    const job = await this.prisma.geoJob.findUnique({
      where: { id: jobId },
      select: { type: true, trigger: true, params: true },
    });
    if (job?.type !== GeoJobType.IMPORT_COUNTRY) return;
    const params = job.params as {
      skipFollowUps?: boolean;
      boundariesOnly?: boolean;
    } | null;
    if (params?.skipFollowUps || params?.boundariesOnly) return;
    const trigger = job.trigger as JobTrigger;
    try {
      if (setting('OAM_ROUTING_AFTER_IMPORT') !== 'false') {
        await this.launcher.startRoutingRebuild(trigger);
      }
      if (setting('OAM_TILES_AFTER_IMPORT') !== 'false') {
        await this.launcher.startTilesBuild(trigger);
      }
    } catch (error) {
      this.logger.error(`Follow-up jobs not queued: ${String(error)}`);
    }
  }
}
