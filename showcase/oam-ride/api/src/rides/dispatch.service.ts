import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { and, eq, lt, sql } from 'drizzle-orm';
import type { Offer } from '@contract';
import { config } from '../config.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { drivers, offers, rides } from '../db/schema.js';
import { LiveService } from '../live/live.service.js';
import { QuotesService } from './quotes.service.js';
import { recordEvent } from './ride-events.js';

/** Interrogés ensemble : le premier qui accepte prend la course. */
const WAVE = 3;

/**
 * Cherche un chauffeur, par vagues. L'état de la recherche est dans la base :
 * un serveur redémarré la reprend, et plusieurs serveurs ne se gênent pas.
 */
@Injectable()
export class DispatchService {
  private readonly logger = new Logger('Recherche');
  private busy = false;

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly quotes: QuotesService,
    private readonly live: LiveService,
  ) {}

  @Interval(1_000)
  async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.expire();
      const waiting = await this.db
        .select({ id: rides.id })
        .from(rides)
        .where(
          and(
            eq(rides.status, 'searching'),
            sql`not exists (select 1 from ${offers} where ${offers.rideId} = ${rides.id} and ${offers.status} = 'pending')`,
          ),
        );
      await Promise.all(waiting.map(({ id }) => this.next(id)));
    } catch (error) {
      this.logger.error(error);
    } finally {
      this.busy = false;
    }
  }

  /** Interroge la vague suivante, ou renonce quand le délai est passé. */
  async next(rideId: string): Promise<void> {
    const [ride] = await this.db.select().from(rides).where(eq(rides.id, rideId));
    if (!ride || ride.status !== 'searching') return;
    if (Date.now() - (await this.searchStart(rideId, ride.requestedAt)) > config().SEARCH_SECONDS * 1000) {
      return this.giveUp(rideId);
    }
    const approaches = (await this.quotes.nearby(ride.pickup, ride.kind, { rideId })).slice(0, WAVE);
    if (approaches.length === 0) return;

    const sent = await this.db.transaction(async (tx) => {
      // La course a pu être annulée ou servie pendant le calcul des temps.
      const [locked] = await tx
        .select({ status: rides.status })
        .from(rides)
        .where(eq(rides.id, rideId))
        .for('update');
      if (locked?.status !== 'searching') return [];
      return tx
        .insert(offers)
        .values(
          approaches.map((approach) => ({
            rideId,
            driverId: approach.driverId,
            approachMeters: approach.meters,
            approachSeconds: approach.seconds,
            expiresAt: sql`now() + make_interval(secs => ${config().OFFER_SECONDS})`,
          })),
        )
        // Un chauffeur appelé au même instant pour une autre course est laissé.
        .onConflictDoNothing()
        .returning();
    });
    for (const offer of sent) this.live.to(offer.driverId, 'offer', toOffer(offer, ride));
    if (sent.length > 0) await this.live.ride(rideId);
  }

  /** La demande en attente d'un chauffeur, pour un appareil qui revient. */
  async pendingFor(driverId: string): Promise<Offer | null> {
    const [row] = await this.db
      .select({ offer: offers, ride: rides })
      .from(offers)
      .innerJoin(rides, eq(rides.id, offers.rideId))
      .where(
        and(
          eq(offers.driverId, driverId),
          eq(offers.status, 'pending'),
          sql`${offers.expiresAt} > now()`,
        ),
      );
    return row ? toOffer(row.offer, row.ride) : null;
  }

  private async expire(): Promise<void> {
    const gone = await this.db
      .update(offers)
      .set({ status: 'expired', answeredAt: new Date() })
      .where(and(eq(offers.status, 'pending'), lt(offers.expiresAt, sql`now()`)))
      .returning({ id: offers.id, driverId: offers.driverId });
    for (const { id, driverId } of gone) this.live.to(driverId, 'offerClosed', { id, reason: 'expired' });
  }

  /** La recherche repart de zéro quand un chauffeur renonce après avoir accepté. */
  private async searchStart(rideId: string, requestedAt: Date): Promise<number> {
    const { rows } = await this.db.execute<{ at: Date | string | null }>(
      sql`select max(at) as at from ride_events where ride_id = ${rideId} and status = 'searching'`,
    );
    const at = rows[0]?.at;
    return at ? new Date(at).getTime() : requestedAt.getTime();
  }

  private async giveUp(rideId: string): Promise<void> {
    const done = await this.db.transaction(async (tx) => {
      const [ride] = await tx
        .update(rides)
        .set({ status: 'unserved', endedAt: new Date() })
        .where(and(eq(rides.id, rideId), eq(rides.status, 'searching')))
        .returning({ id: rides.id });
      if (ride) await recordEvent(tx, rideId, 'unserved', null);
      return ride !== undefined;
    });
    if (done) await this.live.ride(rideId);
  }

  /** Un téléphone éteint ne reste pas « en ligne ». */
  @Interval(15_000)
  async dropSilent(): Promise<void> {
    const gone = await this.db
      .update(drivers)
      .set({ online: false, onlineSince: null })
      .where(
        and(
          eq(drivers.online, true),
          sql`${drivers.positionAt} < now() - interval '3 minutes'`,
          sql`not exists (select 1 from ${rides} where ${rides.driverId} = ${drivers.userId} and ${rides.status} in ('assigned', 'arrived', 'in_progress'))`,
        ),
      )
      .returning({ id: drivers.userId });
    for (const { id } of gone) this.live.to(id, 'account');
  }
}

function toOffer(offer: typeof offers.$inferSelect, ride: typeof rides.$inferSelect): Offer {
  return {
    id: offer.id,
    rideId: ride.id,
    kind: ride.kind,
    pickup: ride.pickup,
    dropoff: ride.dropoff,
    approachMeters: offer.approachMeters,
    approachSeconds: offer.approachSeconds,
    distanceMeters: ride.distanceMeters,
    durationSeconds: ride.durationSeconds,
    estimate: ride.fare.amount,
    note: ride.note,
    expiresAt: offer.expiresAt.toISOString(),
  };
}
