import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/** Journal d'un job, tel que l'interface l'affiche. */
export interface JobLogEntry {
  at: string;
  level: 'info' | 'warn' | 'error';
  message: string;
}

/** Au-delà, un journal de job pèse plus lourd que le travail qu'il décrit. */
const MAX_LOG_ENTRIES = 500;

/** Journal d'un travail, tel que l'interface l'affiche. */
@Injectable()
export class GeoJobLogService {
  /** La dernière écriture : deux lignes en même temps en perdraient une. */
  private last: Promise<void> = Promise.resolve();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ajoute une ligne au journal.
   *
   * Plafonné : un journal sans limite finit par peser plus lourd que le travail
   * qu'il décrit, et rend la ligne illisible dans l'interface. On conserve les
   * plus RÉCENTES — ce sont elles qui expliquent un échec.
   */
  log(
    jobId: string,
    message: string,
    level: JobLogEntry['level'] = 'info',
  ): Promise<void> {
    const entry = { at: new Date().toISOString(), level, message };
    const written = this.last.then(() => this.append(jobId, entry));
    this.last = written.catch(() => undefined);
    return written;
  }

  private async append(jobId: string, entry: JobLogEntry): Promise<void> {
    const job = await this.prisma.geoJob.findUnique({
      where: { id: jobId },
      select: { logs: true },
    });
    if (!job) return;

    const logs = ((job.logs as unknown as JobLogEntry[] | null) ?? []).concat(
      entry,
    );

    await this.prisma.geoJob.update({
      where: { id: jobId },
      data: {
        logs: logs.slice(-MAX_LOG_ENTRIES) as unknown as Prisma.InputJsonValue,
      },
    });
  }
}
