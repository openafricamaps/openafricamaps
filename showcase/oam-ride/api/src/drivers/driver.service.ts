import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { DriverProfile, Earnings, EarningsDay, Point, Vehicle } from '@contract';
import { explainDuplicate } from '../auth/auth.service.js';
import { ApiError } from '../common/api-error.js';
import { config } from '../config.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { drivers, offers, rides, vehicles } from '../db/schema.js';
import { addDays, dayIn, mondayOf } from '../domain/local-time.js';
import { ENGAGED } from '../domain/ride-state.js';
import { ratingsOf, summaryColumns, toSummary } from '../rides/ride-view.js';

@Injectable()
export class DriverService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async profile(userId: string): Promise<DriverProfile> {
    const [row] = await this.db
      .select({ driver: drivers, vehicle: vehicles })
      .from(drivers)
      .innerJoin(vehicles, eq(vehicles.driverId, drivers.userId))
      .where(eq(drivers.userId, userId));
    if (!row) throw ApiError.notFound();
    const rating = (await ratingsOf(this.db, [userId])).get(userId);
    const { kind, model, color, plate } = row.vehicle;
    return {
      review: row.driver.review,
      reviewNote: row.driver.reviewNote,
      licence: row.driver.licence,
      vehicle: { kind, model, color, plate },
      online: row.driver.online,
      rating: rating?.rating ?? null,
      ratingCount: rating?.ratingCount ?? 0,
      simulated: row.driver.simulated,
    };
  }

  /** En ligne, il faut une position : sans elle, personne ne peut l'appeler. */
  async setOnline(userId: string, online: boolean, position: Point | null): Promise<DriverProfile> {
    const profile = await this.profile(userId);
    if (online) {
      if (profile.review !== 'approved') {
        throw ApiError.conflict('NOT_APPROVED', 'Votre dossier n’est pas encore validé.');
      }
      if (!position) {
        throw new ApiError(400, 'POSITION_NEEDED', 'Activez la localisation pour être appelé.');
      }
      const latest = { position, positionAt: new Date(), heading: null, speed: null };
      await this.db
        .update(drivers)
        .set({
          online: true,
          onlineSince: sql`coalesce(${drivers.onlineSince}, now())`,
          ...latest,
        })
        .where(eq(drivers.userId, userId));
    } else {
      if (await this.engaged(userId)) {
        throw ApiError.conflict('RIDE_IN_PROGRESS', 'Terminez la course avant de vous arrêter.');
      }
      await this.db
        .update(drivers)
        .set({ online: false, onlineSince: null })
        .where(eq(drivers.userId, userId));
      await this.db
        .update(offers)
        .set({ status: 'declined', answeredAt: new Date() })
        .where(and(eq(offers.driverId, userId), eq(offers.status, 'pending')));
    }
    return this.profile(userId);
  }

  /** Un autre véhicule doit être validé de nouveau. */
  async changeVehicle(userId: string, vehicle: Vehicle): Promise<DriverProfile> {
    if (await this.engaged(userId)) {
      throw ApiError.conflict('RIDE_IN_PROGRESS', 'Terminez la course avant de changer de véhicule.');
    }
    await this.db
      .transaction(async (tx) => {
        await tx.update(vehicles).set(vehicle).where(eq(vehicles.driverId, userId));
        await tx
          .update(drivers)
          .set({ review: 'pending', reviewNote: null, online: false, onlineSince: null })
          .where(and(eq(drivers.userId, userId), inArray(drivers.review, ['approved', 'rejected', 'pending'])));
      })
      .catch(explainDuplicate);
    return this.profile(userId);
  }

  /** Revenus d'aujourd'hui et d'une semaine, du lundi au dimanche, à l'heure de Bamako. */
  async earnings(userId: string, week?: string): Promise<Earnings> {
    const zone = config().SERVICE_TIME_ZONE;
    const today = dayIn(zone, new Date());
    const monday = mondayOf(week ?? today);
    const day = sql<string>`to_char(${rides.endedAt} at time zone ${zone}, 'YYYY-MM-DD')`;
    const done = and(eq(rides.driverId, userId), eq(rides.status, 'completed'));
    const between = sql`(${rides.endedAt} at time zone ${zone})::date between ${monday}::date and ${addDays(monday, 6)}::date`;

    const [totals, latest, todayRows] = await Promise.all([
      this.db
        .select({ day, amount: sql<number>`sum(${rides.price})::int`, rides: sql<number>`count(*)::int` })
        .from(rides)
        .where(and(done, between))
        .groupBy(sql`1`),
      this.db
        .select(summaryColumns)
        .from(rides)
        .where(and(done, between))
        .orderBy(desc(rides.endedAt))
        .limit(100),
      this.db
        .select({
          amount: sql<number>`coalesce(sum(${rides.price}), 0)::int`,
          rides: sql<number>`count(*)::int`,
        })
        .from(rides)
        .where(
          and(done, sql`(${rides.endedAt} at time zone ${zone})::date = ${today}::date`),
        ),
    ]);
    const days: EarningsDay[] = Array.from({ length: 7 }, (_, index) => {
      const name = addDays(monday, index);
      return totals.find((one) => one.day === name) ?? { day: name, amount: 0, rides: 0 };
    });
    return {
      today: { day: today, ...todayRows[0]! },
      week: {
        from: monday,
        amount: days.reduce((total, one) => total + one.amount, 0),
        rides: days.reduce((total, one) => total + one.rides, 0),
        days,
      },
      rides: latest.map(toSummary),
    };
  }

  async engaged(userId: string): Promise<boolean> {
    const [ride] = await this.db
      .select({ id: rides.id })
      .from(rides)
      .where(and(eq(rides.driverId, userId), inArray(rides.status, [...ENGAGED])));
    return ride !== undefined;
  }
}
