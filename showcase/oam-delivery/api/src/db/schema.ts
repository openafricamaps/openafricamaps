import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  FeeLine,
  Hours,
  Motif,
  OrderEventType,
  OrderItem,
  Place,
  TourMethod,
  TourStop,
} from '@contract';
import { geoLine, geoPoint, geoPolygon } from './geo-types.js';

const id = () => uuid('id').primaryKey().defaultRandom();
const moment = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => moment('created_at').notNull().defaultNow();
const demo = () => boolean('demo').notNull().default(false);
const bytes = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

export const role = pgEnum('role', ['client', 'courier', 'merchant', 'admin']);
export const review = pgEnum('review', ['pending', 'approved', 'refused']);
export const vehicleKind = pgEnum('vehicle_kind', ['moto', 'tricycle', 'car', 'truck']);
export const shopKind = pgEnum('shop_kind', ['restaurant', 'bakery', 'grocery', 'market', 'hardware']);
export const orderKind = pgEnum('order_kind', ['shop', 'parcel', 'goods']);
export const sizeClass = pgEnum('size_class', ['small', 'medium', 'large', 'bulky', 'freight']);
export const orderStatus = pgEnum('order_status', [
  'placed',
  'preparing',
  'ready',
  'on_the_way',
  'delivered',
  'refused',
  'cancelled',
  'returned',
]);
export const courierSearch = pgEnum('courier_search', ['idle', 'searching', 'found', 'none']);
export const payer = pgEnum('payer', ['sender', 'recipient']);
export const offerStatus = pgEnum('offer_status', ['sent', 'accepted', 'declined', 'expired']);

export const users = pgTable('users', {
  id: id(),
  role: role('role').notNull(),
  name: text('name').notNull(),
  phone: text('phone').notNull().unique('users_phone'),
  passwordHash: text('password_hash').notNull(),
  suspended: boolean('suspended').notNull().default(false),
  demo: demo(),
  createdAt: createdAt(),
});

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    family: uuid('family').notNull(),
    hash: text('hash').notNull().unique('refresh_tokens_hash'),
    expiresAt: moment('expires_at').notNull(),
    rotatedAt: moment('rotated_at'),
    revokedAt: moment('revoked_at'),
    createdAt: createdAt(),
  },
  (table) => [
    index('refresh_tokens_family').on(table.family),
    index('refresh_tokens_user').on(table.userId),
  ],
);

/** Carnet d'adresses d'un client. */
export const addresses = pgTable(
  'addresses',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    place: jsonb('place').$type<Place>().notNull(),
    note: text('note'),
    createdAt: createdAt(),
  },
  (table) => [index('addresses_user').on(table.userId)],
);

export const shops = pgTable(
  'shops',
  {
    id: id(),
    ownerId: uuid('owner_id')
      .notNull()
      .unique('shops_owner')
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: shopKind('kind').notNull(),
    motif: text('motif').$type<Motif>().notNull(),
    description: text('description'),
    phone: text('phone').notNull(),
    position: geoPoint('position').notNull(),
    place: jsonb('place').$type<Place>().notNull(),
    hours: jsonb('hours').$type<Hours>().notNull(),
    prepMinutes: integer('prep_minutes').notNull().default(20),
    zoneMinutes: integer('zone_minutes').notNull().default(20),
    /** Null tant qu'OpenAfricaMaps ne l'a pas calculée : le commerce ne livre alors nulle part. */
    zone: geoPolygon('zone'),
    paused: boolean('paused').notNull().default(false),
    review: review('review').notNull().default('pending'),
    reviewNote: text('review_note'),
    demo: demo(),
    createdAt: createdAt(),
  },
  (table) => [
    index('shops_position').using('gist', table.position),
    index('shops_zone').using('gist', table.zone),
    check('shops_prep', sql`${table.prepMinutes} between 0 and 180`),
    check('shops_zone_minutes', sql`${table.zoneMinutes} between 5 and 40`),
  ],
);

/** Photos envoyées, déjà réécrites en WebP par le serveur. */
export const images = pgTable('images', {
  id: id(),
  shopId: uuid('shop_id')
    .notNull()
    .references(() => shops.id, { onDelete: 'cascade' }),
  data: bytes('data').notNull(),
  createdAt: createdAt(),
});

export const products = pgTable(
  'products',
  {
    id: id(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    price: integer('price').notNull(),
    section: text('section').notNull(),
    weightGrams: integer('weight_grams').notNull(),
    motif: text('motif').$type<Motif>().notNull(),
    imageId: uuid('image_id').references(() => images.id, { onDelete: 'set null' }),
    available: boolean('available').notNull().default(true),
    /** Un produit vendu reste lisible dans l'historique : il est retiré, pas effacé. */
    removedAt: moment('removed_at'),
    rank: serial('rank'),
    createdAt: createdAt(),
  },
  (table) => [
    index('products_shop').on(table.shopId),
    check('products_price', sql`${table.price} between 0 and 10000000`),
    check('products_weight', sql`${table.weightGrams} between 0 and 1500000`),
  ],
);

export const couriers = pgTable(
  'couriers',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    vehicle: vehicleKind('vehicle').notNull(),
    model: text('model').notNull(),
    plate: text('plate').notNull().unique('couriers_plate'),
    licence: text('licence').notNull(),
    review: review('review').notNull().default('pending'),
    reviewNote: text('review_note'),
    online: boolean('online').notNull().default(false),
    position: geoPoint('position'),
    heading: real('heading'),
    speed: real('speed'),
    positionAt: moment('position_at'),
    simulated: boolean('simulated').notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [index('couriers_position').using('gist', table.position)],
);

export const tariffs = pgTable('tariffs', {
  vehicle: vehicleKind('vehicle').primaryKey(),
  base: integer('base').notNull(),
  includedMeters: integer('included_meters').notNull(),
  perKm: integer('per_km').notNull(),
  maxOrders: smallint('max_orders').notNull(),
  maxWeightGrams: integer('max_weight_grams').notNull(),
});

/** Un prix annoncé, gardé ici : le téléphone ne renvoie que l'identifiant. */
export const quotes = pgTable(
  'quotes',
  {
    id: id(),
    clientId: uuid('client_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: orderKind('kind').notNull(),
    shopId: uuid('shop_id').references(() => shops.id, { onDelete: 'cascade' }),
    pickup: jsonb('pickup').$type<Place>().notNull(),
    pickupNote: text('pickup_note'),
    dropoff: jsonb('dropoff').$type<Place>().notNull(),
    dropoffNote: text('dropoff_note'),
    items: jsonb('items').$type<OrderItem[]>().notNull(),
    itemsTotal: integer('items_total').notNull(),
    size: sizeClass('size').notNull(),
    weightGrams: integer('weight_grams').notNull(),
    vehicle: vehicleKind('vehicle').notNull(),
    distanceMeters: integer('distance_meters').notNull(),
    durationSeconds: integer('duration_seconds').notNull(),
    route: geoLine('route').notNull(),
    carRoute: boolean('car_route').notNull(),
    fee: integer('fee').notNull(),
    feeLines: jsonb('fee_lines').$type<FeeLine[]>().notNull(),
    expiresAt: moment('expires_at').notNull(),
    createdAt: createdAt(),
  },
  (table) => [index('quotes_client').on(table.clientId)],
);

export const orders = pgTable(
  'orders',
  {
    id: id(),
    code: text('code').notNull(),
    /** Une commande par prix annoncé : renvoyer la même demande ne commande pas deux fois. */
    quoteId: uuid('quote_id').unique('orders_quote'),
    kind: orderKind('kind').notNull(),
    status: orderStatus('status').notNull(),
    search: courierSearch('search').notNull().default('idle'),
    searchAt: moment('search_at'),
    clientId: uuid('client_id')
      .notNull()
      .references(() => users.id),
    shopId: uuid('shop_id').references(() => shops.id),
    courierId: uuid('courier_id').references(() => couriers.userId),
    recipientName: text('recipient_name'),
    recipientPhone: text('recipient_phone'),
    pickup: jsonb('pickup').$type<Place>().notNull(),
    pickupPoint: geoPoint('pickup_point').notNull(),
    pickupNote: text('pickup_note'),
    dropoff: jsonb('dropoff').$type<Place>().notNull(),
    dropoffPoint: geoPoint('dropoff_point').notNull(),
    dropoffNote: text('dropoff_note'),
    contents: text('contents'),
    size: sizeClass('size').notNull(),
    weightGrams: integer('weight_grams').notNull(),
    vehicle: vehicleKind('vehicle').notNull(),
    items: jsonb('items').$type<OrderItem[]>().notNull(),
    itemsTotal: integer('items_total').notNull(),
    fee: integer('fee').notNull(),
    payer: payer('payer').notNull().default('recipient'),
    distanceMeters: integer('distance_meters').notNull(),
    durationSeconds: integer('duration_seconds').notNull(),
    route: geoLine('route').notNull(),
    carRoute: boolean('car_route').notNull(),
    handoverCode: text('handover_code').notNull(),
    codeAttempts: smallint('code_attempts').notNull().default(0),
    codeLockedUntil: moment('code_locked_until'),
    prepMinutes: integer('prep_minutes'),
    acceptedAt: moment('accepted_at'),
    readyAt: moment('ready_at'),
    courierAt: moment('courier_at'),
    atPickupAt: moment('at_pickup_at'),
    pickedUpAt: moment('picked_up_at'),
    atDoorAt: moment('at_door_at'),
    endedAt: moment('ended_at'),
    reason: text('reason'),
    cashSettledAt: moment('cash_settled_at'),
    demo: demo(),
    createdAt: createdAt(),
  },
  (table) => [
    index('orders_client').on(table.clientId, table.createdAt),
    index('orders_shop').on(table.shopId, table.createdAt),
    index('orders_courier').on(table.courierId, table.createdAt),
    index('orders_created').on(table.createdAt),
    index('orders_searching')
      .on(table.searchAt)
      .where(sql`${table.search} = 'searching'`),
    // Deux commandes en cours ne portent jamais le même numéro.
    uniqueIndex('orders_live_code')
      .on(table.code)
      .where(sql`${table.endedAt} is null`),
    check('orders_money', sql`${table.itemsTotal} >= 0 and ${table.fee} >= 0`),
    check('orders_shop_kind', sql`(${table.kind} = 'shop') = (${table.shopId} is not null)`),
  ],
);

export const orderEvents = pgTable(
  'order_events',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    type: text('type').$type<OrderEventType>().notNull(),
    actorId: uuid('actor_id').references(() => users.id),
    at: moment('at').notNull().defaultNow(),
  },
  (table) => [index('order_events_order').on(table.orderId)],
);

/** À qui une commande a été proposée, et sa réponse. */
export const offers = pgTable(
  'offers',
  {
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    courierId: uuid('courier_id')
      .notNull()
      .references(() => couriers.userId, { onDelete: 'cascade' }),
    status: offerStatus('status').notNull().default('sent'),
    approachMeters: integer('approach_meters'),
    approachSeconds: integer('approach_seconds'),
    expiresAt: moment('expires_at').notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.orderId, table.courierId] }),
    index('offers_courier').on(table.courierId),
  ],
);

/** La tournée d'un livreur : une seule à la fois, recalculée quand ses arrêts changent. */
export const tours = pgTable('tours', {
  courierId: uuid('courier_id')
    .primaryKey()
    .references(() => couriers.userId, { onDelete: 'cascade' }),
  stops: jsonb('stops').$type<StoredStop[]>().notNull(),
  route: geoLine('route'),
  distanceMeters: integer('distance_meters'),
  durationSeconds: integer('duration_seconds'),
  method: text('method').$type<TourMethod>().notNull(),
  carRoute: boolean('car_route').notNull(),
  computedAt: moment('computed_at').notNull(),
});

/** Le reste d'un arrêt est relu dans les commandes. */
export type StoredStop = Pick<TourStop, 'id' | 'kind' | 'legMeters' | 'legSeconds' | 'arriveAt'> & {
  orderIds: string[];
};

export const positions = pgTable(
  'positions',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    courierId: uuid('courier_id')
      .notNull()
      .references(() => couriers.userId, { onDelete: 'cascade' }),
    position: geoPoint('position').notNull(),
    heading: real('heading'),
    speed: real('speed'),
    accuracy: real('accuracy'),
    /** Heure du téléphone : reconnaît un lot envoyé deux fois. */
    deviceAt: bigint('device_at', { mode: 'number' }).notNull(),
    at: moment('at').notNull(),
  },
  (table) => [
    uniqueIndex('positions_once').on(table.courierId, table.deviceAt),
    index('positions_track').on(table.courierId, table.at),
  ],
);

export const auditLog = pgTable(
  'audit_log',
  {
    id: id(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    target: text('target'),
    details: text('details'),
    at: moment('at').notNull().defaultNow(),
  },
  (table) => [index('audit_log_at').on(table.at)],
);
