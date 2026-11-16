import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { progressFromSteps, type JobStep, type StepStatus } from './job-steps';

/** Avancement d'un travail en cours : étapes, compteurs, journal. */
@Injectable()
export class GeoJobProgressService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Marque une étape et recalcule l'avancement.
   *
   * Le pourcentage est DÉRIVÉ des étapes, jamais transmis par l'appelant : un
   * pourcentage saisi à la main finit toujours par contredire la liste affichée
   * juste en dessous, et c'est précisément ce qui fait douter l'utilisateur.
   */
  async setStep(
    jobId: string,
    stepKey: string,
    status: StepStatus,
    detail?: string,
  ) {
    const job = await this.prisma.geoJob.findUnique({
      where: { id: jobId },
      select: { steps: true },
    });
    if (!job) return;

    const steps = (job.steps as unknown as JobStep[] | null) ?? [];
    const now = new Date().toISOString();

    const updated = steps.map((step) =>
      step.key === stepKey
        ? {
            ...step,
            status,
            detail: detail ?? step.detail,
            startedAt: status === 'running' ? now : step.startedAt,
            endedAt:
              status === 'done' || status === 'skipped' || status === 'failed'
                ? now
                : step.endedAt,
          }
        : step,
    );

    const current = updated.find((step) => step.status === 'running');

    await this.prisma.geoJob.update({
      where: { id: jobId },
      data: {
        steps: updated as unknown as Prisma.InputJsonValue,
        progress: progressFromSteps(updated),
        currentStep: current?.label ?? null,
      },
    });
  }

  /**
   * Fusionne des compteurs dans les statistiques du job.
   *
   * Fusion et non remplacement : chaque étape rapporte ce qu'elle sait, sans
   * avoir à connaître ce que les précédentes ont écrit.
   */
  async mergeStats(jobId: string, stats: Record<string, number>) {
    const job = await this.prisma.geoJob.findUnique({
      where: { id: jobId },
      select: { stats: true },
    });
    if (!job) return;

    const current = (job.stats as Record<string, number> | null) ?? {};
    const merged: Record<string, number> = { ...current };
    for (const [key, value] of Object.entries(stats)) {
      merged[key] = (merged[key] ?? 0) + value;
    }

    await this.prisma.geoJob.update({
      where: { id: jobId },
      data: { stats: merged },
    });
  }
}
