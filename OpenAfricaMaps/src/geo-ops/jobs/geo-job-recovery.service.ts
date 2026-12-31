import { Injectable, Logger } from '@nestjs/common';
import { GeoJobStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { GeoJobLifecycleService } from './geo-job-lifecycle.service';

/** How often a worker says that the job it runs is alive. */
export const HEARTBEAT_MS = 30_000;

/** Silence after which nobody runs a job any more. */
const STALE_JOB_TIMEOUT_MS = 5 * 60_000;

@Injectable()
export class GeoJobRecoveryService {
  private readonly logger = new Logger(GeoJobRecoveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly lifecycle: GeoJobLifecycleService,
  ) {}

  /** Says that a running job is alive, also during a long silent step. */
  async beat(jobId: string): Promise<void> {
    await this.prisma.geoJob.updateMany({
      where: { id: jobId, status: GeoJobStatus.RUNNING },
      data: { updatedAt: new Date() },
    });
  }

  /**
   * Fails the jobs whose worker is gone. A job still `RUNNING` holds the whole
   * queue, so this runs regularly, not only at startup.
   *
   * Abandoned, and not merely running: with two workers, the one that starts
   * must not end the job of the other.
   */
  async releaseOrphans(): Promise<number> {
    const orphans = await this.prisma.geoJob.findMany({
      where: {
        status: GeoJobStatus.RUNNING,
        updatedAt: { lt: new Date(Date.now() - STALE_JOB_TIMEOUT_MS) },
      },
      select: { id: true },
    });
    for (const { id } of orphans) {
      this.logger.warn(`Job ${id} was abandoned: marked as failed.`);
      await this.lifecycle.fail(id, INTERRUPTED);
    }
    return orphans.length;
  }
}

export const INTERRUPTED =
  'Interrupted by a restart of the service. Resume the import to go on.';
