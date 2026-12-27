import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import type { Page, Ride, RideStatus, RideSummary } from '@contract';
import type { Identity } from '../auth/auth.decorators.js';
import { ApiError } from '../common/api-error.js';
import { config } from '../config.js';
import { violated, type Database, type Transaction } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { drivers, offers, quotes, rides } from '../db/schema.js';
import { finalPrice } from '../domain/fare.js';
import { hourIn } from '../domain/local-time.js';
import { ACTIVE, assertMove, isEngaged } from '../domain/ride-state.js';
import { metersBetween } from '../domain/track.js';
import { PositionsService } from '../drivers/positions.service.js';
import { LiveService } from '../live/live.service.js';
import { OamService } from '../oam/oam.service.js';
import { DispatchService } from './dispatch.service.js';
import { recordEvent } from './ride-events.js';
import { readRide, summaryColumns, toSummary, type Viewer } from './ride-view.js';

/** « Je suis arrivé » n'est accepté que près du client. */
const ARRIVAL_METERS = 400;
const PAGE = 20;
/** Une estimation sert à tous ceux qui la demandent pendant ce temps. */
const ETA_MS = 10_000;

type RideRow = typeof rides.$inferSelect;

@Injectable()
export class RidesService {
  private readonly etas = new Map<string, { at: number; seconds: Promise<number | null> }>();

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly oam: OamService,
    private readonly live: LiveService,
    private readonly dispatch: DispatchService,
    private readonly positions: PositionsService,
  ) {}

  // ── Client ────────────────────────────────────────────────────────────────

  /** Commande au prix d'un devis. La même demande envoyée deux fois donne la même course. */
  async order(clientId: string, quoteId: string, note: string | null): Promise<Ride> {
    const [already] = await this.db
      .select({ id: rides.id })
      .from(rides)
      .where(and(eq(rides.quoteId, quoteId), eq(rides.clientId, clientId)));
    if (already) return this.view(already.id, 'client');

    const [quote] = await this.db
      .select()
      .from(quotes)
      .where(and(eq(quotes.id, quoteId), eq(quotes.clientId, clientId)));
    if (!quote) throw ApiError.notFound('Ce devis n’existe pas.');
    if (quote.expiresAt < new Date()) {
      throw ApiError.conflict('QUOTE_EXPIRED', 'Ce prix a expiré. Demandez-en un nouveau.');
    }
    const pickupArea = await this.oam.areaOf(quote.pickup);
    const rideId = await this.db
      .transaction(async (tx) => {
        const [ride] = await tx
          .insert(rides)
          .values({
            code: newCode(),
            clientId,
            quoteId,
            kind: quote.kind,
            pickup: quote.pickup,
            pickupAt: quote.pickup,
            dropoff: quote.dropoff,
            dropoffAt: quote.dropoff,
            pickupArea,
            note,
            distanceMeters: quote.distanceMeters,
            durationSeconds: quote.durationSeconds,
            route: quote.route,
            rule: quote.rule,
            fare: quote.fare,
          })
          .returning({ id: rides.id });
        await recordEvent(tx, ride!.id, 'searching', clientId);
        return ride!.id;
      })
      .catch((error: unknown) => {
        const constraint = violated(error);
        if (constraint) {
          throw ApiError.conflict('RIDE_IN_PROGRESS', 'Vous avez déjà une course en cours.');
        }
        throw error;
      });
    await this.dispatch.next(rideId);
    await this.live.ride(rideId);
    return this.view(rideId, 'client');
  }

  async rate(clientId: string, rideId: string, stars: number, comment: string | null): Promise<Ride> {
    const [ride] = await this.db
      .update(rides)
      .set({ stars, comment })
      .where(
        and(
          eq(rides.id, rideId),
          eq(rides.clientId, clientId),
          eq(rides.status, 'completed'),
          sql`${rides.stars} is null`,
        ),
      )
      .returning({ id: rides.id });
    if (!ride) throw ApiError.conflict('CANNOT_RATE', 'Cette course ne peut plus être notée.');
    return this.view(rideId, 'client');
  }

  // ── Chauffeur ─────────────────────────────────────────────────────────────

  /**
   * Un chauffeur prend la course. La ligne de la course est verrouillée : deux
   * chauffeurs qui acceptent ensemble passent l'un après l'autre, et le second
   * trouve une course déjà prise.
   */
  async accept(driverId: string, offerId: string): Promise<Ride> {
    const { rideId, withdrawn } = await this.db
      .transaction(async (tx) => {
        const [found] = await tx
          .select({ rideId: offers.rideId })
          .from(offers)
          .where(and(eq(offers.id, offerId), eq(offers.driverId, driverId)));
        if (!found) throw ApiError.notFound('Cette demande n’existe plus.');
        const ride = await lock(tx, found.rideId);
        // Relue après le verrou : elle a pu être retirée pendant l'attente.
        const [offer] = await tx
          .select({
            status: offers.status,
            seconds: offers.approachSeconds,
            late: sql<boolean>`${offers.expiresAt} < now()`,
          })
          .from(offers)
          .where(eq(offers.id, offerId));
        if (ride.status !== 'searching' || offer!.status === 'withdrawn') {
          throw ApiError.conflict('RIDE_TAKEN', 'Un autre chauffeur a pris cette course.');
        }
        if (offer!.status !== 'pending' || offer!.late) {
          throw ApiError.conflict('OFFER_EXPIRED', 'Le délai de réponse est passé.');
        }
        const [driver] = await tx.select().from(drivers).where(eq(drivers.userId, driverId));
        if (!driver?.online || driver.review !== 'approved') {
          throw ApiError.conflict('OFFLINE', 'Passez en ligne pour prendre une course.');
        }
        await this.move(tx, ride, 'assigned', { id: driverId, role: 'driver' }, null, {
          driverId,
          assignedAt: new Date(),
          pickupSeconds: offer!.seconds,
        });
        await tx
          .update(offers)
          .set({ status: 'accepted', answeredAt: new Date() })
          .where(eq(offers.id, offerId));
        return { rideId: ride.id, withdrawn: await withdraw(tx, ride.id) };
      })
      .catch((error: unknown) => {
        if (violated(error) === 'one_ride_per_driver') {
          throw ApiError.conflict('ALREADY_DRIVING', 'Vous avez déjà une course en cours.');
        }
        throw error;
      });
    for (const other of withdrawn) {
      this.live.to(other.driverId, 'offerClosed', { id: other.id, reason: 'taken' });
    }
    await this.live.ride(rideId);
    return this.view(rideId, 'driver');
  }

  async decline(driverId: string, offerId: string): Promise<void> {
    const [offer] = await this.db
      .update(offers)
      .set({ status: 'declined', answeredAt: new Date() })
      .where(
        and(eq(offers.id, offerId), eq(offers.driverId, driverId), eq(offers.status, 'pending')),
      )
      .returning({ rideId: offers.rideId });
    // Le tour suivant de la recherche interrogera quelqu'un d'autre.
    if (offer) await this.live.ride(offer.rideId);
  }

  async arrive(user: Identity, rideId: string): Promise<Ride> {
    await this.step(user, rideId, 'arrived', { arrivedAt: new Date() }, async (_tx, ride) => {
      const [driver] = await this.db
        .select({ position: drivers.position })
        .from(drivers)
        .where(eq(drivers.userId, user.id));
      // Un repère au milieu d'un terrain est loin de la route où la course commence.
      const [longitude, latitude] = ride.route.coordinates[0]!;
      const near = [ride.pickup, { latitude, longitude }].some(
        (point) => !driver?.position || metersBetween(driver.position, point) <= ARRIVAL_METERS,
      );
      if (!near) {
        throw ApiError.conflict('TOO_FAR', 'Vous êtes encore loin du point de départ.');
      }
    });
    return this.view(rideId, 'driver');
  }

  async start(user: Identity, rideId: string): Promise<Ride> {
    await this.step(user, rideId, 'in_progress', { startedAt: new Date() });
    return this.view(rideId, 'driver');
  }

  /** Fin de course : mesure la distance roulée, puis fixe le prix à payer. */
  async complete(user: Identity, rideId: string): Promise<Ride> {
    const [ride] = await this.db.select().from(rides).where(eq(rides.id, rideId));
    if (!ride || ride.driverId !== user.id) throw ApiError.notFound();
    // Vérifié ici pour ne pas mesurer en vain, puis de nouveau sous verrou.
    assertMove(ride.status, 'completed', 'driver');
    const endedAt = new Date();
    const fixes = await this.positions.track(user.id, ride.startedAt ?? ride.requestedAt, endedAt);
    const driven = await this.oam.driven(fixes, ride.kind);
    const fare = finalPrice(ride.rule, ride.fare, {
      distanceMeters: ride.distanceMeters,
      durationSeconds: ride.durationSeconds,
      drivenMeters: driven?.meters ?? null,
      hour: hourIn(config().SERVICE_TIME_ZONE, ride.requestedAt),
    });
    await this.step(user, rideId, 'completed', {
      endedAt,
      price: fare.amount,
      finalFare: fare,
      drivenMeters: driven?.meters ?? null,
      matched: driven?.matched ?? null,
      track:
        fixes.length > 1
          ? {
              type: 'LineString',
              coordinates: fixes.map(({ longitude, latitude }) => [longitude, latitude]),
            }
          : null,
    });
    return this.view(rideId, 'driver');
  }

  /** Le chauffeur renonce avant d'arriver : la course cherche quelqu'un d'autre. */
  async release(user: Identity, rideId: string, reason: string): Promise<void> {
    await this.step(
      user,
      rideId,
      'searching',
      { driverId: null, assignedAt: null, pickupSeconds: null },
      // Ceux qui n'ont pas eu le temps de répondre peuvent être rappelés.
      async (tx) => {
        await tx
          .delete(offers)
          .where(and(eq(offers.rideId, rideId), eq(offers.status, 'withdrawn')));
      },
      reason,
    );
    await this.dispatch.next(rideId);
  }

  // ── Annulation ────────────────────────────────────────────────────────────

  async cancel(user: Identity, rideId: string, reason: string): Promise<Ride> {
    const { withdrawn, driverId } = await this.db.transaction(async (tx) => {
      const ride = await lock(tx, rideId);
      this.assertParty(user, ride);
      if (user.role === 'driver' && ride.status === 'arrived') {
        const waited = Date.now() - (ride.arrivedAt?.getTime() ?? 0);
        if (waited < config().NO_SHOW_SECONDS * 1000) {
          throw ApiError.conflict('TOO_EARLY', 'Attendez encore le client avant d’annuler.');
        }
      }
      await this.move(tx, ride, 'cancelled', user, reason, {
        endedAt: new Date(),
        cancelledBy: user.role,
        cancelReason: reason,
      });
      return { withdrawn: await withdraw(tx, rideId), driverId: ride.driverId };
    });
    for (const other of withdrawn) {
      this.live.to(other.driverId, 'offerClosed', { id: other.id, reason: 'cancelled' });
    }
    await this.live.ride(rideId);
    return this.view(rideId, user.id === driverId ? 'driver' : user.role === 'admin' ? 'admin' : 'client');
  }

  // ── Lecture ───────────────────────────────────────────────────────────────

  async get(user: Identity, rideId: string): Promise<Ride> {
    const [ride] = await this.db.select().from(rides).where(eq(rides.id, rideId));
    if (!ride) throw ApiError.notFound();
    this.assertParty(user, ride);
    return this.view(rideId, user.role);
  }

  /** La course en cours de la personne, que l'application rouvre au démarrage. */
  async active(user: Identity): Promise<Ride | null> {
    const mine = user.role === 'driver' ? rides.driverId : rides.clientId;
    const [ride] = await this.db
      .select({ id: rides.id })
      .from(rides)
      .where(and(eq(mine, user.id), inArray(rides.status, [...ACTIVE])));
    return ride ? this.view(ride.id, user.role) : null;
  }

  /** Temps restant du chauffeur : jusqu'au client, puis jusqu'à la destination. */
  async eta(user: Identity, rideId: string): Promise<{ seconds: number | null }> {
    const [ride] = await this.db.select().from(rides).where(eq(rides.id, rideId));
    if (!ride) throw ApiError.notFound();
    this.assertParty(user, ride);
    if (!ride.driverId || !isEngaged(ride.status)) return { seconds: null };
    if (ride.status === 'arrived') return { seconds: 0 };

    const now = Date.now();
    for (const [key, { at }] of this.etas) if (now - at > ETA_MS) this.etas.delete(key);
    const key = `${ride.id}:${ride.status}`;
    let known = this.etas.get(key);
    if (!known) {
      const [driver] = await this.db
        .select({ position: drivers.position })
        .from(drivers)
        .where(eq(drivers.userId, ride.driverId));
      if (!driver?.position) return { seconds: null };
      const goal = ride.status === 'assigned' ? ride.pickup : ride.dropoff;
      known = { at: now, seconds: this.oam.secondsTo(driver.position, goal, ride.kind) };
      this.etas.set(key, known);
    }
    return { seconds: await known.seconds };
  }

  async history(user: Identity, before?: string): Promise<Page<RideSummary>> {
    const mine = user.role === 'driver' ? rides.driverId : rides.clientId;
    const rows = await this.db
      .select(summaryColumns)
      .from(rides)
      .where(
        and(
          eq(mine, user.id),
          inArray(rides.status, ['completed', 'cancelled', 'unserved']),
          before ? lt(rides.requestedAt, new Date(before)) : undefined,
        ),
      )
      .orderBy(desc(rides.requestedAt))
      .limit(PAGE + 1);
    const items = rows.slice(0, PAGE).map(toSummary);
    return { items, next: rows.length > PAGE ? items.at(-1)!.requestedAt : null };
  }

  // ── Interne ───────────────────────────────────────────────────────────────

  private async view(rideId: string, viewer: Viewer): Promise<Ride> {
    const ride = await readRide(this.db, rideId, viewer);
    if (!ride) throw ApiError.notFound();
    return ride;
  }

  /** Une étape faite par le chauffeur de la course. */
  private async step(
    user: Identity,
    rideId: string,
    to: RideStatus,
    values: Partial<RideRow>,
    before?: (tx: Transaction, ride: RideRow) => Promise<void>,
    note: string | null = null,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const ride = await lock(tx, rideId);
      if (ride.driverId !== user.id) throw ApiError.notFound();
      await before?.(tx, ride);
      await this.move(tx, ride, to, user, note, values);
    });
    await this.live.ride(rideId);
  }

  private async move(
    tx: Transaction,
    ride: RideRow,
    to: RideStatus,
    actor: Pick<Identity, 'id' | 'role'>,
    note: string | null,
    values: Partial<RideRow>,
  ): Promise<void> {
    assertMove(ride.status, to, actor.role);
    await tx.update(rides).set({ ...values, status: to }).where(eq(rides.id, ride.id));
    await recordEvent(tx, ride.id, to, actor.id, note);
  }

  /** Une course d'autrui n'existe pas, plutôt que d'être interdite. */
  private assertParty(user: Identity, ride: RideRow): void {
    if (user.role === 'admin') return;
    if (user.role === 'client' && ride.clientId === user.id) return;
    if (user.role === 'driver' && ride.driverId === user.id) return;
    throw ApiError.notFound();
  }
}

async function lock(tx: Transaction, rideId: string): Promise<RideRow> {
  const [ride] = await tx.select().from(rides).where(eq(rides.id, rideId)).for('update');
  if (!ride) throw ApiError.notFound();
  return ride;
}

function withdraw(tx: Transaction, rideId: string) {
  return tx
    .update(offers)
    .set({ status: 'withdrawn', answeredAt: new Date() })
    .where(and(eq(offers.rideId, rideId), eq(offers.status, 'pending')))
    .returning({ id: offers.id, driverId: offers.driverId });
}

/** Quatre signes faciles à dire au téléphone : ni O ni 0, ni I ni 1. */
export function newCode(): string {
  const signs = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 4 }, () => signs[randomInt(signs.length)]).join('');
}

