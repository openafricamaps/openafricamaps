import { Injectable, Logger } from '@nestjs/common';
import { GeoJobStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Silence au-delà duquel un travail est réputé abandonné.
 *
 * Confortablement au-dessus du plus long silence d'un travail sain : le
 * téléchargement d'un extrait national peut durer deux à trois minutes sans
 * écrire une ligne. Trop court, on tuerait un import valide ; trop long, un
 * job réellement mort resterait « en cours » sous les yeux de l'administrateur.
 */
const STALE_JOB_TIMEOUT_MS = 15 * 60 * 1000;

@Injectable()
export class GeoJobRecoveryService {
  private readonly logger = new Logger(GeoJobRecoveryService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Marque en échec les travaux ABANDONNÉS.
   *
   * ⚠️ « ABANDONNÉ » ET NON « EN COURS » — la distinction est essentielle.
   *
   * Une première version marquait en échec TOUS les jobs `RUNNING` au
   * démarrage. Sur une seule instance, cela rattrape correctement un
   * redémarrage. Sur deux, le démarrage de la seconde TUE le travail que la
   * première est en train d'exécuter — ce qui annule exactement la sécurité
   * multi-instances que `FOR UPDATE SKIP LOCKED` apporte à la réclamation.
   * Observé en conditions réelles : un import en cours, marqué « interrompu par
   * un redémarrage » alors qu'il tournait.
   *
   * On ne reprend donc que ce que PLUS PERSONNE ne touche. Le worker rafraîchit
   * `updatedAt` à chaque étape, chaque compteur et chaque ligne de journal :
   * un silence prolongé signifie qu'aucun worker n'est aux commandes.
   */
  async releaseOrphans(): Promise<number> {
    const staleBefore = new Date(Date.now() - STALE_JOB_TIMEOUT_MS);

    const result = await this.prisma.geoJob.updateMany({
      where: { status: GeoJobStatus.RUNNING, updatedAt: { lt: staleBefore } },
      data: {
        status: GeoJobStatus.FAILED,
        error: 'Interrompu par un redémarrage du serveur.',
        completedAt: new Date(),
      },
    });

    if (result.count > 0) {
      this.logger.warn(
        `${result.count} travail(aux) abandonné(s) marqué(s) en échec.`,
      );
    }
    return result.count;
  }
}
