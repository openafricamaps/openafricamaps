import { Inject, Injectable } from '@nestjs/common';
import { and, eq, exists, inArray, isNotNull, not, sql } from 'drizzle-orm';
import type { FareRule, Point, Quote, QuoteOption, VehicleKind } from '@contract';
import { ApiError } from '../common/api-error.js';
import type { Spot } from '../common/zod-pipe.js';
import { config } from '../config.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { pointText } from '../db/geo-types.js';
import { drivers, fares, offers, quotes, rides, vehicles } from '../db/schema.js';
import { rankByApproach, type Approach } from '../domain/choose-drivers.js';
import { priceOf } from '../domain/fare.js';
import { hourIn } from '../domain/local-time.js';
import { ENGAGED } from '../domain/ride-state.js';
import { metersBetween } from '../domain/track.js';
import { MATRIX_ORIGINS, OamService } from '../oam/oam.service.js';

const VALID_MINUTES = 10;
const SHORTEST_METERS = 150;
/** Rayon de recherche des chauffeurs, à vol d'oiseau. */
const SEARCH_METERS = 8_000;
/** Une position plus vieille n'est plus celle du chauffeur. */
export const FRESH_SECONDS = 90;

@Injectable()
export class QuotesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly oam: OamService,
  ) {}

  /** Un prix ferme par type de véhicule, gardé dix minutes. */
  async quote(clientId: string, from: Spot, to: Spot): Promise<Quote> {
    if (metersBetween(from, to) < SHORTEST_METERS) {
      throw new ApiError(422, 'TOO_CLOSE', 'L’arrivée est à deux pas du départ. Choisissez-en une plus loin.', 'to');
    }
    await this.assertServed(from, to);
    const [pickup, dropoff, rules] = await Promise.all([
      this.oam.describe(from, from.name),
      this.oam.describe(to, to.name),
      this.db.select().from(fares),
    ]);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + VALID_MINUTES * 60_000);
    const hour = hourIn(config().SERVICE_TIME_ZONE, now);

    const options = await Promise.all(
      (['moto', 'car'] as const).map(async (kind): Promise<QuoteOption> => {
        const found = rules.find((one) => one.kind === kind);
        if (!found) throw new Error(`Aucun tarif pour ${kind} : lancez pnpm db:migrate.`);
        const { updatedAt: _, ...rule } = found satisfies FareRule & { updatedAt: Date };
        const [route, [closest]] = await Promise.all([
          this.oam.route(from, to, kind),
          this.nearby(from, kind, { limit: 5 }),
        ]);
        const fare = priceOf(rule, { ...route, hour });
        const [saved] = await this.db
          .insert(quotes)
          .values({
            clientId,
            kind,
            pickup,
            dropoff,
            distanceMeters: route.distanceMeters,
            durationSeconds: route.durationSeconds,
            route: route.geometry,
            rule,
            fare,
            expiresAt,
          })
          .returning({ id: quotes.id });
        return {
          id: saved!.id,
          kind,
          distanceMeters: route.distanceMeters,
          durationSeconds: route.durationSeconds,
          route: route.geometry,
          fare,
          pickupSeconds: closest?.seconds ?? null,
          carRoute: route.carRoute,
        };
      }),
    );
    return { pickup, dropoff, options, expiresAt: expiresAt.toISOString() };
  }

  /**
   * Chauffeurs libres, du plus rapide au plus lent à venir. PostGIS présélectionne
   * par distance, la matrice d'OpenAfricaMaps range par temps de trajet.
   */
  async nearby(
    at: Point,
    kind: VehicleKind,
    { limit = MATRIX_ORIGINS, rideId }: { limit?: number; rideId?: string } = {},
  ): Promise<Approach[]> {
    const here = sql`${pointText(at)}::geography`;
    const found = await this.db
      .select({
        driverId: drivers.userId,
        position: drivers.position,
        meters: sql<number>`st_distance(${drivers.position}, ${here})`,
        idleSince: sql<Date>`coalesce((select max(${rides.endedAt}) from ${rides} where ${rides.driverId} = ${drivers.userId}), ${drivers.onlineSince}, now())`.mapWith(
          (value: string) => new Date(value),
        ),
      })
      .from(drivers)
      .innerJoin(vehicles, eq(vehicles.driverId, drivers.userId))
      .where(
        and(
          eq(drivers.online, true),
          eq(drivers.review, 'approved'),
          eq(vehicles.kind, kind),
          isNotNull(drivers.position),
          sql`${drivers.positionAt} > now() - make_interval(secs => ${FRESH_SECONDS})`,
          sql`st_dwithin(${drivers.position}, ${here}, ${SEARCH_METERS})`,
          not(
            exists(
              this.db
                .select({ one: sql`1` })
                .from(rides)
                .where(and(eq(rides.driverId, drivers.userId), inArray(rides.status, [...ENGAGED]))),
            ),
          ),
          // Déjà appelé ailleurs, ou déjà interrogé pour cette course.
          sql`not exists (select 1 from ${offers} where ${offers.driverId} = ${drivers.userId}
            and (${offers.status} = 'pending' ${rideId ? sql`or ${offers.rideId} = ${rideId}` : sql``}))`,
        ),
      )
      .orderBy(sql`${drivers.position} <-> ${here}`)
      .limit(Math.min(limit, MATRIX_ORIGINS));
    if (found.length === 0) return [];
    const table = await this.oam.approach(
      found.map((one) => one.position!),
      at,
      kind,
    );
    return rankByApproach(
      found.map(({ driverId, meters, idleSince }) => ({
        driverId,
        meters,
        idleSince: idleSince.getTime(),
      })),
      table,
    );
  }

  private async assertServed(from: Point, to: Point): Promise<void> {
    const { PICKUP_MARGIN_METERS, DROPOFF_MARGIN_METERS } = config();
    const [start = Infinity, end = Infinity] = await this.oam.distanceToArea([from, to]);
    if (start > PICKUP_MARGIN_METERS) {
      throw new ApiError(422, 'PICKUP_OUTSIDE', 'Ce départ est hors de la zone desservie.', 'from');
    }
    if (end > DROPOFF_MARGIN_METERS) {
      throw new ApiError(
        422,
        'DROPOFF_OUTSIDE',
        'Cette destination est trop loin : nos chauffeurs n’y vont pas.',
        'to',
      );
    }
  }
}
