import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { GeoJobStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { GeoJobsService } from '../geo-jobs.service';
import type { JobStep, StepStatus } from './job-steps';

/** Message court pour l'administrateur (« [object Object] » n'apprend rien). */
function readableError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === 'string' ? error : 'Erreur inconnue';
}

/** Fin de vie d'un travail : terminé, en échec ou annulé. */
@Injectable()
export class GeoJobLifecycleService {
  private readonly logger = new Logger(GeoJobLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: GeoJobsService,
  ) {}

  async complete(jobId: string) {
    // Les étapes restées en attente sont SAUTÉES, pas terminées : les dire
    // « faites » rendrait le journal mensonger.
    const steps = await this.stepsWith(jobId, 'pending', 'skipped');
    return this.prisma.geoJob.update({
      where: { id: jobId },
      data: {
        status: GeoJobStatus.COMPLETED,
        steps: steps as unknown as Prisma.InputJsonValue,
        progress: 100,
        currentStep: null,
        completedAt: new Date(),
      },
    });
  }

  /** La trace technique part dans les journaux serveur, pas dans l'interface. */
  async fail(jobId: string, error: unknown) {
    const message = readableError(error);
    this.logger.error(`Travail ${jobId} en échec : ${String(error)}`);

    const steps = await this.stepsWith(jobId, 'running', 'failed');
    return this.prisma.geoJob.update({
      where: { id: jobId },
      data: {
        status: GeoJobStatus.FAILED,
        steps: steps as unknown as Prisma.InputJsonValue,
        error: message.slice(0, 1000),
        currentStep: null,
        completedAt: new Date(),
      },
    });
  }

  /**
   * Annule un travail.
   *
   * N'annule QUE ce qui n'a pas commencé. Interrompre un import en cours
   * laisserait la base à moitié écrite, dans un état que rien ne décrit —
   * l'arrêt propre d'un travail en vol demande une coopération du moteur
   * d'import, qui n'existe pas encore. Mieux vaut refuser que mentir.
   */
  async cancel(jobId: string) {
    const job = await this.jobs.findOne(jobId);

    if (job.status !== GeoJobStatus.PENDING) {
      throw new NotFoundException(
        `Seul un travail en attente peut être annulé (état actuel : ${job.status}).`,
      );
    }

    return this.prisma.geoJob.update({
      where: { id: jobId },
      data: { status: GeoJobStatus.CANCELLED, completedAt: new Date() },
    });
  }

  /** Étapes du travail, celles au statut `from` passées à `to`. */
  private async stepsWith(jobId: string, from: StepStatus, to: StepStatus) {
    const job = await this.prisma.geoJob.findUnique({
      where: { id: jobId },
      select: { steps: true },
    });
    return ((job?.steps as unknown as JobStep[] | null) ?? []).map((step) =>
      step.status === from ? { ...step, status: to } : step,
    );
  }
}
