import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type {
  AdminDriver,
  AdminRide,
  AdminRideRow,
  AdminUser,
  AuditEntry,
  DriverReview,
  FareRule,
  Page,
  Ride,
  RideStatus,
  Role,
  VehicleKind,
} from '@contract';
import type { Identity } from '../auth/auth.decorators.js';
import { TokensService } from '../auth/tokens.service.js';
import { ApiError } from '../common/api-error.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { auditLog, drivers, fares, offers, rideEvents, rides, users, vehicles } from '../db/schema.js';
import { DriverService } from '../drivers/driver.service.js';
import { LiveService } from '../live/live.service.js';
import { ratingsOf, readRide, summaryColumns, toSummary } from '../rides/ride-view.js';
import { RidesService } from '../rides/rides.service.js';
import { audit } from './audit.js';

const PAGE = 25;
const client = alias(users, 'client');
const driverUser = alias(users, 'driver_user');

/** Ce que l'administration a le droit de décider, et depuis quel état. */
const REVIEWS: Record<Exclude<DriverReview, 'pending'>, readonly DriverReview[]> = {
  approved: ['pending', 'rejected', 'suspended'],
  rejected: ['pending'],
  suspended: ['approved'],
};

export interface RideFilter {
  page: number;
  status?: RideStatus;
  kind?: VehicleKind;
  q?: string;
}

@Injectable()
export class AdminService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly rides: RidesService,
    private readonly driver: DriverService,
    private readonly tokens: TokensService,
    private readonly live: LiveService,
  ) {}

  // ── Courses ───────────────────────────────────────────────────────────────

  async listRides(filter: RideFilter): Promise<Page<AdminRideRow> & { total: number }> {
    const where = and(
      filter.status ? eq(rides.status, filter.status) : undefined,
      filter.kind ? eq(rides.kind, filter.kind) : undefined,
      filter.q
        ? or(
            ilike(rides.code, `${like(filter.q)}%`),
            ilike(client.name, `%${like(filter.q)}%`),
            ilike(driverUser.name, `%${like(filter.q)}%`),
            sql`${rides.pickup} ->> 'label' ilike ${`%${like(filter.q)}%`}`,
            sql`${rides.dropoff} ->> 'label' ilike ${`%${like(filter.q)}%`}`,
          )
        : undefined,
    );
    const from = () =>
      this.db
        .select({
          ...summaryColumns,
          client: client.name,
          driver: driverUser.name,
          demo: rides.demo,
        })
        .from(rides)
        .innerJoin(client, eq(client.id, rides.clientId))
        .leftJoin(driverUser, eq(driverUser.id, rides.driverId))
        .where(where);
    const [rows, [total]] = await Promise.all([
      from()
        .orderBy(desc(rides.requestedAt))
        .limit(PAGE)
        .offset((filter.page - 1) * PAGE),
      this.db
        .select({ value: count() })
        .from(rides)
        .innerJoin(client, eq(client.id, rides.clientId))
        .leftJoin(driverUser, eq(driverUser.id, rides.driverId))
        .where(where),
    ]);
    return {
      items: rows.map(toSummary),
      total: total!.value,
      next: total!.value > filter.page * PAGE ? String(filter.page + 1) : null,
    };
  }

  async ride(id: string): Promise<AdminRide> {
    const view = await readRide(this.db, id, 'admin');
    if (!view) throw ApiError.notFound('Cette course n’existe pas.');
    const actor = alias(users, 'actor');
    const [[extra], events, asked] = await Promise.all([
      this.db
        .select({
          track: rides.track,
          matched: rides.matched,
          fare: rides.fare,
          finalFare: rides.finalFare,
        })
        .from(rides)
        .where(eq(rides.id, id)),
      this.db
        .select({ status: rideEvents.status, at: rideEvents.at, by: actor.name, note: rideEvents.note })
        .from(rideEvents)
        .leftJoin(actor, eq(actor.id, rideEvents.actorId))
        .where(eq(rideEvents.rideId, id))
        .orderBy(asc(rideEvents.id)),
      this.db
        .select({
          driver: users.name,
          status: offers.status,
          approachSeconds: offers.approachSeconds,
          at: offers.createdAt,
        })
        .from(offers)
        .innerJoin(users, eq(users.id, offers.driverId))
        .where(eq(offers.rideId, id))
        .orderBy(asc(offers.createdAt), asc(offers.approachSeconds)),
    ]);
    return {
      ...view,
      track: extra!.track,
      matched: extra!.matched,
      fare: extra!.finalFare ?? extra!.fare,
      events: events.map((event) => ({ ...event, at: event.at.toISOString() })),
      offers: asked.map((offer) => ({ ...offer, at: offer.at.toISOString() })),
    };
  }

  async cancelRide(admin: Identity, id: string, reason: string): Promise<Ride> {
    const ride = await this.rides.cancel(admin, id, reason);
    await this.db.transaction((tx) =>
      audit(tx, admin.id, 'ride.cancelled', ride.code, { rideId: id, reason }),
    );
    return ride;
  }

  // ── Chauffeurs ────────────────────────────────────────────────────────────

  async listDrivers(filter: { review?: DriverReview; q?: string }): Promise<AdminDriver[]> {
    return this.readDrivers(
      and(
        filter.review ? eq(drivers.review, filter.review) : undefined,
        filter.q
          ? or(
              ilike(users.name, `%${like(filter.q)}%`),
              ilike(vehicles.plate, `%${like(filter.q)}%`),
              ilike(users.phone, `%${like(filter.q.replace(/\s/g, ''))}%`),
            )
          : undefined,
      ),
    );
  }

  async getDriver(id: string): Promise<AdminDriver> {
    const [driver] = await this.readDrivers(eq(drivers.userId, id));
    if (!driver) throw ApiError.notFound('Ce chauffeur n’existe pas.');
    return driver;
  }

  async review(
    admin: Identity,
    id: string,
    review: Exclude<DriverReview, 'pending'>,
    note: string | null,
  ): Promise<AdminDriver> {
    if (review === 'suspended' && (await this.driver.engaged(id))) {
      throw ApiError.conflict('RIDE_IN_PROGRESS', 'Ce chauffeur a un client : attendez la fin de la course.');
    }
    await this.db.transaction(async (tx) => {
      const [before] = await tx
        .select({ review: drivers.review, name: users.name })
        .from(drivers)
        .innerJoin(users, eq(users.id, drivers.userId))
        .where(eq(drivers.userId, id))
        .for('update', { of: drivers });
      if (!before) throw ApiError.notFound('Ce chauffeur n’existe pas.');
      if (!REVIEWS[review].includes(before.review)) {
        throw ApiError.conflict('REVIEW_MOVED', 'Ce dossier a déjà changé d’état.');
      }
      await tx
        .update(drivers)
        .set({
          review,
          reviewNote: note,
          ...(review === 'approved' ? {} : { online: false, onlineSince: null }),
        })
        .where(eq(drivers.userId, id));
      const action =
        review === 'approved' && before.review === 'suspended'
          ? 'driver.reinstated'
          : (`driver.${review}` as const);
      await audit(tx, admin.id, action, before.name, { driverId: id, ...(note ? { note } : {}) });
    });
    this.live.to(id, 'account');
    return this.getDriver(id);
  }

  private async readDrivers(where: SQL | undefined): Promise<AdminDriver[]> {
    const rows = await this.db
      .select({
        id: users.id,
        name: users.name,
        phone: users.phone,
        demo: users.demo,
        createdAt: users.createdAt,
        driver: drivers,
        vehicle: vehicles,
        rides: sql<number>`(select count(*)::int from ${rides} where ${rides.driverId} = ${users.id} and ${rides.status} = 'completed')`,
        earned: sql<number>`(select coalesce(sum(${rides.price}), 0)::int from ${rides} where ${rides.driverId} = ${users.id} and ${rides.status} = 'completed')`,
      })
      .from(drivers)
      .innerJoin(users, eq(users.id, drivers.userId))
      .innerJoin(vehicles, eq(vehicles.driverId, drivers.userId))
      .where(where)
      .orderBy(sql`${drivers.review} = 'pending' desc`, desc(drivers.online), asc(users.name))
      .limit(200);
    const ratings = await ratingsOf(
      this.db,
      rows.map((row) => row.id),
    );
    return rows.map(({ driver, vehicle, createdAt, ...row }) => ({
      ...row,
      review: driver.review,
      reviewNote: driver.reviewNote,
      licence: driver.licence,
      vehicle: { kind: vehicle.kind, model: vehicle.model, color: vehicle.color, plate: vehicle.plate },
      online: driver.online,
      rating: ratings.get(row.id)?.rating ?? null,
      ratingCount: ratings.get(row.id)?.ratingCount ?? 0,
      simulated: driver.simulated,
      createdAt: createdAt.toISOString(),
    }));
  }

  // ── Comptes ───────────────────────────────────────────────────────────────

  async listUsers(filter: {
    page: number;
    role?: Role;
    q?: string;
  }): Promise<Page<AdminUser> & { total: number }> {
    const where = and(
      filter.role ? eq(users.role, filter.role) : undefined,
      filter.q
        ? or(
            ilike(users.name, `%${like(filter.q)}%`),
            ilike(users.phone, `%${like(filter.q.replace(/\s/g, ''))}%`),
          )
        : undefined,
    );
    const [rows, [total]] = await Promise.all([
      this.db
        .select({
          id: users.id,
          role: users.role,
          name: users.name,
          phone: users.phone,
          suspended: users.suspended,
          demo: users.demo,
          createdAt: users.createdAt,
          // Écrit à la main : sans jointure, Drizzle retire le nom des tables, et
          // `users.id` devient l'identifiant de la course.
          rides: sql<number>`(select count(*)::int from rides where rides.client_id = users.id or rides.driver_id = users.id)`,
        })
        .from(users)
        .where(where)
        .orderBy(desc(users.createdAt), asc(users.id))
        .limit(PAGE)
        .offset((filter.page - 1) * PAGE),
      this.db.select({ value: count() }).from(users).where(where),
    ]);
    return {
      items: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
      total: total!.value,
      next: total!.value > filter.page * PAGE ? String(filter.page + 1) : null,
    };
  }

  /** Suspendre ferme les connexions tout de suite. */
  async suspendUser(admin: Identity, id: string, suspended: boolean): Promise<void> {
    if (id === admin.id) {
      throw ApiError.conflict('OWN_ACCOUNT', 'Vous ne pouvez pas suspendre votre propre compte.');
    }
    await this.db.transaction(async (tx) => {
      const [busy] = await tx
        .select({ id: rides.id })
        .from(rides)
        .where(
          and(
            or(eq(rides.clientId, id), eq(rides.driverId, id)),
            inArray(rides.status, ['assigned', 'arrived', 'in_progress']),
          ),
        );
      if (suspended && busy) {
        throw ApiError.conflict('RIDE_IN_PROGRESS', 'Une course est en cours : annulez-la d’abord.');
      }
      const [user] = await tx
        .update(users)
        .set({ suspended })
        .where(eq(users.id, id))
        .returning({ name: users.name });
      if (!user) throw ApiError.notFound('Ce compte n’existe pas.');
      if (suspended) {
        await tx
          .update(drivers)
          .set({ online: false, onlineSince: null })
          .where(eq(drivers.userId, id));
      }
      await audit(tx, admin.id, suspended ? 'user.suspended' : 'user.reinstated', user.name, {
        userId: id,
      });
    });
    if (suspended) {
      await this.tokens.revokeUser(id);
      this.live.disconnect(id);
    }
  }

  // ── Tarifs ────────────────────────────────────────────────────────────────

  async fares(): Promise<(FareRule & { updatedAt: string })[]> {
    const rows = await this.db.select().from(fares).orderBy(asc(fares.kind));
    return rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
  }

  /** Les courses déjà commandées gardent leur ancien tarif. */
  async changeFare(admin: Identity, rule: FareRule): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(fares).where(eq(fares.kind, rule.kind)).for('update');
      if (!before) throw ApiError.notFound();
      const changed = Object.fromEntries(
        (['base', 'perKm', 'perMinute', 'minimum', 'nightPercent'] as const)
          .filter((key) => before[key] !== rule[key])
          .map((key) => [key, { from: before[key], to: rule[key] }]),
      );
      if (Object.keys(changed).length === 0) return;
      await tx
        .update(fares)
        .set({ ...rule, updatedAt: new Date() })
        .where(eq(fares.kind, rule.kind));
      await audit(tx, admin.id, 'fare.changed', rule.kind, changed);
    });
  }

  // ── Journal ───────────────────────────────────────────────────────────────

  async journal(page: number): Promise<Page<AuditEntry>> {
    const rows = await this.db
      .select({
        id: auditLog.id,
        at: auditLog.at,
        actor: users.name,
        action: auditLog.action,
        target: auditLog.target,
        detail: auditLog.detail,
      })
      .from(auditLog)
      .leftJoin(users, eq(users.id, auditLog.actorId))
      .orderBy(desc(auditLog.id))
      .limit(PAGE + 1)
      .offset((page - 1) * PAGE);
    return {
      items: rows.slice(0, PAGE).map((row) => ({
        ...row,
        id: String(row.id),
        at: row.at.toISOString(),
        actor: row.actor ?? 'Compte supprimé',
      })),
      next: rows.length > PAGE ? String(page + 1) : null,
    };
  }
}

/** `%` et `_` tapés par la personne sont des signes, pas des jokers. */
function like(text: string): string {
  return text.replace(/[\\%_]/g, (sign) => `\\${sign}`);
}
