import { and, avg, count, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DriverCard, Ride, RideSummary } from '@contract';
import type { Database, Transaction } from '../db/client.js';
import { drivers, offers, rides, users, vehicles } from '../db/schema.js';
import { isEngaged } from '../domain/ride-state.js';

export type Viewer = 'client' | 'driver' | 'admin';

const client = alias(users, 'client');
const driverUser = alias(users, 'driver_user');

/** Note moyenne et nombre de notes de chaque chauffeur demandé. */
export async function ratingsOf(db: Database | Transaction, ids: string[]) {
  if (ids.length === 0) return new Map<string, { rating: number | null; ratingCount: number }>();
  const rows = await db
    .select({ id: rides.driverId, rating: avg(rides.stars).mapWith(Number), ratingCount: count() })
    .from(rides)
    .where(and(inArray(rides.driverId, ids), isNotNull(rides.stars)))
    .groupBy(rides.driverId);
  return new Map(
    rows.map((row) => [
      row.id!,
      { rating: Math.round(row.rating * 10) / 10, ratingCount: row.ratingCount },
    ]),
  );
}

/**
 * Une course telle qu'une personne a le droit de la voir : les numéros et la
 * position du chauffeur ne sortent que pendant la course.
 */
export async function readRide(
  db: Database | Transaction,
  rideId: string,
  viewer: Viewer,
): Promise<Ride | null> {
  const [row] = await db
    .select({
      ride: rides,
      clientName: client.name,
      clientPhone: client.phone,
      driver: drivers,
      driverName: driverUser.name,
      driverPhone: driverUser.phone,
      vehicle: vehicles,
      asked: sql<number>`(select count(*)::int from ${offers} where ${offers.rideId} = ${rides.id})`,
    })
    .from(rides)
    .innerJoin(client, eq(client.id, rides.clientId))
    .leftJoin(drivers, eq(drivers.userId, rides.driverId))
    .leftJoin(driverUser, eq(driverUser.id, rides.driverId))
    .leftJoin(vehicles, eq(vehicles.driverId, rides.driverId))
    .where(eq(rides.id, rideId));
  if (!row) return null;

  const { ride, driver, vehicle } = row;
  const live = isEngaged(ride.status);
  let card: DriverCard | null = null;
  if (driver && vehicle) {
    const rating = (await ratingsOf(db, [driver.userId])).get(driver.userId);
    card = {
      id: driver.userId,
      name: row.driverName!,
      phone: live || viewer === 'admin' ? row.driverPhone : null,
      rating: rating?.rating ?? null,
      ratingCount: rating?.ratingCount ?? 0,
      vehicle: {
        kind: vehicle.kind,
        model: vehicle.model,
        color: vehicle.color,
        plate: vehicle.plate,
      },
      simulated: driver.simulated,
    };
  }
  return {
    id: ride.id,
    code: ride.code,
    status: ride.status,
    kind: ride.kind,
    pickup: ride.pickup,
    dropoff: ride.dropoff,
    note: ride.note,
    distanceMeters: ride.distanceMeters,
    durationSeconds: ride.durationSeconds,
    route: ride.route,
    estimate: ride.fare.amount,
    ceiling: ride.fare.ceiling,
    price: ride.price,
    drivenMeters: ride.drivenMeters,
    driver: card,
    client:
      viewer === 'client'
        ? null
        : {
            id: ride.clientId,
            name: row.clientName,
            phone: live || viewer === 'admin' ? row.clientPhone : null,
          },
    driverPosition:
      live && driver?.position && driver.positionAt
        ? {
            ...driver.position,
            heading: driver.heading,
            speed: driver.speed,
            at: driver.positionAt.toISOString(),
          }
        : null,
    pickupSeconds: ride.pickupSeconds,
    asked: row.asked,
    rating: ride.stars ? { stars: ride.stars, comment: ride.comment } : null,
    cancelledBy: ride.cancelledBy,
    cancelReason: ride.cancelReason,
    demo: ride.demo,
    requestedAt: ride.requestedAt.toISOString(),
    assignedAt: ride.assignedAt?.toISOString() ?? null,
    arrivedAt: ride.arrivedAt?.toISOString() ?? null,
    startedAt: ride.startedAt?.toISOString() ?? null,
    endedAt: ride.endedAt?.toISOString() ?? null,
  };
}

export const summaryColumns = {
  id: rides.id,
  code: rides.code,
  status: rides.status,
  kind: rides.kind,
  from: sql<string>`${rides.pickup} ->> 'label'`,
  to: sql<string>`${rides.dropoff} ->> 'label'`,
  amount: sql<number>`coalesce(${rides.price}, (${rides.fare} ->> 'amount')::int)`,
  requestedAt: rides.requestedAt,
  stars: rides.stars,
};

export function toSummary<T extends { requestedAt: Date }>(
  row: T & Omit<RideSummary, 'requestedAt'>,
): Omit<T, 'requestedAt'> & RideSummary {
  return { ...row, requestedAt: row.requestedAt.toISOString() };
}
