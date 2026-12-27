import type { Fare, FareRule, Place } from '@contract';
import { sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { geoLine, geoPoint } from './geo-types.js';

const moment = (name: string) => timestamp(name, { withTimezone: true });
const created = () => moment('created_at').notNull().defaultNow();

export const roleType = pgEnum('role', ['client', 'driver', 'admin']);
export const vehicleKind = pgEnum('vehicle_kind', ['moto', 'car']);
export const reviewType = pgEnum('driver_review', ['pending', 'approved', 'rejected', 'suspended']);
export const rideStatus = pgEnum('ride_status', [
  'searching',
  'assigned',
  'arrived',
  'in_progress',
  'completed',
  'cancelled',
  'unserved',
]);
export const offerStatus = pgEnum('offer_status', [
  'pending',
  'accepted',
  'declined',
  'expired',
  'withdrawn',
]);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    role: roleType('role').notNull(),
    name: text('name').notNull(),
    phone: text('phone').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    suspended: boolean('suspended').notNull().default(false),
    /** Créé par `pnpm db:seed`. */
    demo: boolean('demo').notNull().default(false),
    createdAt: created(),
  },
  (table) => [index('users_role').on(table.role, table.createdAt)],
);

/** Une ligne par jeton renouvelable. Seule son empreinte est gardée. */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Commun à tous les jetons nés d'une même connexion. */
    family: uuid('family').notNull(),
    hash: text('hash').notNull().unique(),
    expiresAt: moment('expires_at').notNull(),
    rotatedAt: moment('rotated_at'),
    revokedAt: moment('revoked_at'),
    createdAt: created(),
  },
  (table) => [index('refresh_family').on(table.family), index('refresh_user').on(table.userId)],
);

export const drivers = pgTable(
  'drivers',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    review: reviewType('review').notNull().default('pending'),
    reviewNote: text('review_note'),
    licence: text('licence').notNull(),
    online: boolean('online').notNull().default(false),
    onlineSince: moment('online_since'),
    /** Piloté par `pnpm simulate`. */
    simulated: boolean('simulated').notNull().default(false),
    position: geoPoint('position'),
    heading: real('heading'),
    speed: real('speed'),
    positionAt: moment('position_at'),
  },
  (table) => [
    index('drivers_position').using('gist', table.position),
    index('drivers_online').on(table.online, table.positionAt),
    check('online_needs_approval', sql`not ${table.online} or ${table.review} = 'approved'`),
  ],
);

export const vehicles = pgTable('vehicles', {
  driverId: uuid('driver_id')
    .primaryKey()
    .references(() => drivers.userId, { onDelete: 'cascade' }),
  kind: vehicleKind('kind').notNull(),
  model: text('model').notNull(),
  color: text('color').notNull(),
  plate: text('plate').notNull().unique(),
});

export const fares = pgTable('fares', {
  kind: vehicleKind('kind').primaryKey(),
  base: integer('base').notNull(),
  perKm: integer('per_km').notNull(),
  perMinute: integer('per_minute').notNull(),
  minimum: integer('minimum').notNull(),
  nightPercent: integer('night_percent').notNull(),
  updatedAt: moment('updated_at').notNull().defaultNow(),
});

/** Un prix annoncé. Le client commande avec son identifiant, jamais avec un montant. */
export const quotes = pgTable(
  'quotes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    clientId: uuid('client_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: vehicleKind('kind').notNull(),
    pickup: jsonb('pickup').$type<Place>().notNull(),
    dropoff: jsonb('dropoff').$type<Place>().notNull(),
    distanceMeters: integer('distance_meters').notNull(),
    durationSeconds: integer('duration_seconds').notNull(),
    route: geoLine('route').notNull(),
    rule: jsonb('rule').$type<FareRule>().notNull(),
    fare: jsonb('fare').$type<Fare>().notNull(),
    expiresAt: moment('expires_at').notNull(),
    createdAt: created(),
  },
  (table) => [index('quotes_expiry').on(table.expiresAt)],
);

export const rides = pgTable(
  'rides',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull(),
    clientId: uuid('client_id')
      .notNull()
      .references(() => users.id),
    driverId: uuid('driver_id').references(() => drivers.userId),
    /** Une commande renvoyée après une coupure retrouve sa course. */
    quoteId: uuid('quote_id').unique(),
    kind: vehicleKind('kind').notNull(),
    status: rideStatus('status').notNull().default('searching'),
    pickup: jsonb('pickup').$type<Place>().notNull(),
    pickupAt: geoPoint('pickup_at').notNull(),
    dropoff: jsonb('dropoff').$type<Place>().notNull(),
    dropoffAt: geoPoint('dropoff_at').notNull(),
    /** Quartier de départ, pour les statistiques. */
    pickupArea: text('pickup_area'),
    note: text('note'),
    distanceMeters: integer('distance_meters').notNull(),
    durationSeconds: integer('duration_seconds').notNull(),
    route: geoLine('route').notNull(),
    rule: jsonb('rule').$type<FareRule>().notNull(),
    fare: jsonb('fare').$type<Fare>().notNull(),
    price: integer('price'),
    finalFare: jsonb('final_fare').$type<Fare>(),
    pickupSeconds: integer('pickup_seconds'),
    drivenMeters: integer('driven_meters'),
    track: geoLine('track'),
    matched: geoLine('matched'),
    stars: smallint('stars'),
    comment: text('comment'),
    cancelledBy: roleType('cancelled_by'),
    cancelReason: text('cancel_reason'),
    demo: boolean('demo').notNull().default(false),
    requestedAt: moment('requested_at').notNull().defaultNow(),
    assignedAt: moment('assigned_at'),
    arrivedAt: moment('arrived_at'),
    startedAt: moment('started_at'),
    endedAt: moment('ended_at'),
  },
  (table) => [
    // La base refuse deux courses en même temps, même si le code se trompe.
    uniqueIndex('one_ride_per_driver')
      .on(table.driverId)
      .where(sql`status in ('assigned', 'arrived', 'in_progress')`),
    uniqueIndex('one_ride_per_client')
      .on(table.clientId)
      .where(sql`status in ('searching', 'assigned', 'arrived', 'in_progress')`),
    index('rides_client').on(table.clientId, table.requestedAt),
    index('rides_driver').on(table.driverId, table.endedAt),
    index('rides_requested').on(table.requestedAt),
    index('rides_status').on(table.status),
    check('stars_range', sql`${table.stars} is null or ${table.stars} between 1 and 5`),
    check(
      'driver_when_engaged',
      sql`${table.status} not in ('assigned', 'arrived', 'in_progress', 'completed') or ${table.driverId} is not null`,
    ),
    check('price_when_completed', sql`${table.status} <> 'completed' or ${table.price} is not null`),
  ],
);

export const rideEvents = pgTable(
  'ride_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    rideId: uuid('ride_id')
      .notNull()
      .references(() => rides.id, { onDelete: 'cascade' }),
    status: rideStatus('status').notNull(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    note: text('note'),
    at: moment('at').notNull().defaultNow(),
  },
  (table) => [index('events_ride').on(table.rideId, table.id)],
);

export const offers = pgTable(
  'offers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    rideId: uuid('ride_id')
      .notNull()
      .references(() => rides.id, { onDelete: 'cascade' }),
    driverId: uuid('driver_id')
      .notNull()
      .references(() => drivers.userId, { onDelete: 'cascade' }),
    status: offerStatus('status').notNull().default('pending'),
    approachMeters: integer('approach_meters').notNull(),
    approachSeconds: integer('approach_seconds').notNull(),
    expiresAt: moment('expires_at').notNull(),
    answeredAt: moment('answered_at'),
    createdAt: created(),
  },
  (table) => [
    uniqueIndex('one_offer_per_ride').on(table.rideId, table.driverId),
    uniqueIndex('one_pending_offer').on(table.driverId).where(sql`status = 'pending'`),
    index('offers_expiry').on(table.expiresAt).where(sql`status = 'pending'`),
  ],
);

/** Trace des chauffeurs. Effacée après 30 jours. */
export const positions = pgTable(
  'positions',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    driverId: uuid('driver_id')
      .notNull()
      .references(() => drivers.userId, { onDelete: 'cascade' }),
    position: geoPoint('position').notNull(),
    heading: real('heading'),
    speed: real('speed'),
    accuracy: real('accuracy'),
    /** Heure du téléphone, telle quelle : reconnaît une position renvoyée. */
    deviceAt: bigint('device_at', { mode: 'number' }).notNull(),
    /** La même, corrigée du décalage de l'horloge du téléphone. */
    at: moment('at').notNull(),
  },
  (table) => [
    uniqueIndex('positions_once').on(table.driverId, table.deviceAt),
    index('positions_time').on(table.driverId, table.at),
  ],
);

export const auditLog = pgTable(
  'audit_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    target: text('target'),
    detail: jsonb('detail').$type<Record<string, unknown>>(),
    at: moment('at').notNull().defaultNow(),
  },
  (table) => [index('audit_time').on(table.at)],
);
