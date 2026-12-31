import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { GeoJobExecutorService } from './jobs/geo-job-executor.service';
import { GeoJobRecoveryService } from './jobs/geo-job-recovery.service';

/**
 * Le worker : il réclame les travaux en attente et les exécute.
 *
 * POURQUOI DANS LE MÊME PROCESSUS QUE L'API
 * Un processus séparé imposerait un second déploiement, une seconde
 * configuration et une seconde source d'incidents — pour un volume de quelques
 * travaux par jour. La séparation reste possible SANS RÉÉCRITURE le jour où le
 * calcul menacera la latence de l'API : il suffira de démarrer ce runner dans
 * un binaire à part, `GEO_WORKER_ENABLED` valant faux côté API.
 *
 * TROIS PROPRIÉTÉS QUI COMPTENT
 *
 * 1. **Un seul travail à la fois par instance.** Deux imports simultanés
 *    saturent la base ; la file existe précisément pour sérialiser.
 *
 * 2. **La réclamation est atomique** (voir `GeoJobQueueService.claimNext`).
 *
 * 3. **Un échec ne tue jamais la boucle.** Le worker doit survivre à un job
 *    fautif, sinon un seul import raté gèlerait toute la file.
 */

/** Cadence de scrutation de la file. */
const POLL_INTERVAL_MS = 5_000;
const RECOVERY_INTERVAL_MS = 60_000;

@Injectable()
export class GeoJobRunner implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GeoJobRunner.name);
  private readonly timers: NodeJS.Timeout[] = [];
  /** Empêche deux passes concurrentes dans la même instance. */
  private busy = false;
  private stopping = false;

  constructor(
    private readonly executor: GeoJobExecutorService,
    private readonly recovery: GeoJobRecoveryService,
  ) {}

  async onModuleInit(): Promise<void> {
    // Désactivable par configuration : c'est ce qui permettra de sortir le
    // worker de l'API sans toucher au code.
    if (process.env.GEO_WORKER_ENABLED === 'false') {
      this.logger.log(
        'Worker géographique désactivé (GEO_WORKER_ENABLED=false).',
      );
      return;
    }

    // Un arrêt brutal laisse son travail « en cours », ce qui bloque la file.
    const recover = () =>
      this.recovery.releaseOrphans().catch((error) => {
        this.logger.error(
          `Rattrapage des orphelins impossible : ${String(error)}`,
        );
      });
    await recover();
    this.timers.push(
      setInterval(() => void this.tick(), POLL_INTERVAL_MS),
      setInterval(() => void recover(), RECOVERY_INTERVAL_MS),
    );

    this.logger.log('Worker géographique démarré.');
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    this.timers.forEach(clearInterval);
    await this.executor.interrupt().catch(() => undefined);
  }

  /** Une passe : réclamer un travail, l'exécuter, rendre la main. */
  private async tick(): Promise<void> {
    if (this.busy || this.stopping) return;
    this.busy = true;

    try {
      await this.executor.runNext();
    } catch (error) {
      // Une panne de la boucle elle-même — base injoignable, par exemple — ne
      // doit pas arrêter le worker : la passe suivante réessaiera.
      this.logger.error(`Passe du worker en échec : ${String(error)}`);
    } finally {
      this.busy = false;
    }
  }
}
