import { ConflictException, Injectable } from '@nestjs/common';
import { GeoJobType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { GeoJobsService } from '../geo-jobs.service';
import { initialSteps } from './job-steps';

/**
 * Cycle de vie des travaux géographiques.
 *
 * CE QUE CE SERVICE GARANTIT, ET QUI EST TOUT L'INTÉRÊT D'UNE FILE EN BASE
 *
 * 1. **Un job survit à la fermeture du navigateur.** Un import de pays dure des
 *    dizaines de minutes ; l'administrateur doit pouvoir partir et retrouver
 *    l'état exact en revenant.
 *
 * 2. **Un seul worker prend un job donné.** La réclamation se fait en une seule
 *    instruction SQL avec `FOR UPDATE SKIP LOCKED` : deux instances de
 *    l'application peuvent tourner sans jamais importer le même pays deux fois.
 *
 * 3. **Un pays n'a jamais deux travaux concurrents.** Lancer une synchro
 *    pendant un import produirait deux écritures simultanées sur les mêmes
 *    tables, et un résultat que personne ne saurait expliquer.
 *
 * La file elle-même reste REMPLAÇABLE : rien ici ne fuit vers les contrôleurs.
 * Passer à BullMQ demain consiste à réécrire `claimNext`, pas l'application.
 */

/**
 * Transaction-scoped PostgreSQL advisory lock key used to serialize job claims
 * across the background worker and `oam ... --wait` CLI processes, preventing
 * concurrent heavy builds (e.g. `osrm-extract` + `pmtiles extract`) from
 * exhausting RAM on a 4–8 GB VPS.
 */
export const GEO_JOB_CLAIM_LOCK_KEY = 79120411;

@Injectable()
export class GeoJobQueueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: GeoJobsService,
  ) {}

  /**
   * Met un travail en file.
   *
   * REFUSE si le pays a déjà un travail actif. Ce n'est pas une précaution
   * théorique : deux imports simultanés sur le même pays écriraient en même
   * temps dans `places` et `roads`, et le rapport final de chacun serait faux.
   */
  async enqueue(params: {
    type: GeoJobType;
    countryId?: string | null;
    datasets?: string[];
    /** "api" | "cli" | "schedule" */
    trigger?: string;
    /** Paramètres propres au type (ex. IMPORT_GRAPH : bbox, reset). */
    params?: Prisma.InputJsonValue;
    /**
     * Travail de SUITE mis en file par ce job-là, encore en cours (ex.
     * REBUILD_ROUTING à la fin d'IMPORT_GRAPH) : il ne compte pas comme
     * concurrent. Le worker étant sérialisé, la suite démarre après lui.
     */
    followUpOf?: string;
  }) {
    if (params.countryId) {
      const active = await this.jobs.findActiveForCountry(params.countryId);
      if (active && active.id !== params.followUpOf) {
        throw new ConflictException(
          `Un travail est déjà en cours pour ce pays (${active.type}).`,
        );
      }
    }

    const steps = initialSteps(params.type);

    return this.prisma.geoJob.create({
      data: {
        type: params.type,
        countryId: params.countryId ?? null,
        datasets: params.datasets ?? [],
        trigger: params.trigger ?? 'api',
        params: params.params,
        steps: steps as unknown as Prisma.InputJsonValue,
        progress: 0,
        logs: [],
      },
    });
  }

  /**
   * Réclame le prochain travail en attente, et le marque `RUNNING`.
   *
   * Un verrou consultatif transactionnel (`pg_try_advisory_xact_lock`) associé
   * à `NOT EXISTS (... RUNNING)` garantit qu'un seul travail lourd tourne à la
   * fois sur l'installation (worker + CLI `--wait`), évitant que `osrm-extract`
   * et `pmtiles extract` s'exécutent en parallèle et saturent la RAM.
   */
  async claimNext(): Promise<{ id: string } | null> {
    return this.prisma.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(${GEO_JOB_CLAIM_LOCK_KEY}::bigint) AS locked
      `;
      if (!lock[0]?.locked) return null;

      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        UPDATE "geo_jobs"
        SET "status" = 'RUNNING'::"GeoJobStatus",
            "startedAt" = NOW(),
            "updatedAt" = NOW()
        WHERE "id" = (
          SELECT "id" FROM "geo_jobs"
          WHERE "status" = 'PENDING'::"GeoJobStatus"
            AND NOT EXISTS (
              SELECT 1 FROM "geo_jobs" WHERE "status" = 'RUNNING'::"GeoJobStatus"
            )
          ORDER BY "createdAt" ASC
          FOR UPDATE SKIP LOCKED
          LIMIT 1
        )
        RETURNING "id"
      `;
      return rows[0] ?? null;
    });
  }
}
