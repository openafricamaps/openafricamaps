/**
 * Données de démonstration : `pnpm db:seed`.
 *
 * Tout ce qui est créé ici porte `demo = true`, et l'interface le dit. Relancer le
 * script efface ces données et les recrée ; le reste n'est pas touché. Les
 * trajets, les adresses et les zones viennent d'OpenAfricaMaps ; les personnes,
 * les commerces et les ventes sont inventés.
 */
import 'reflect-metadata';
import { eq, inArray, sql } from 'drizzle-orm';
import type { OrderEventType, OrderKind, OrderStatus, Place, Point, VehicleKind } from '@contract';
import { hashPassword } from '../src/auth/auth.service.js';
import { config } from '../src/config.js';
import { openDatabase, type Transaction } from '../src/db/client.js';
import { migrate } from '../src/db/migrate.js';
import {
  addresses,
  auditLog,
  couriers,
  orderEvents,
  orders,
  products,
  shops,
  tariffs,
  users,
} from '../src/db/schema.js';
import { feeFor } from '../src/domain/fee.js';
import { metersBetween } from '../src/domain/geometry.js';
import { DEFAULT_TARIFFS, SIZE_LIMITS, sizeOf, vehiclesFor } from '../src/domain/load.js';
import { OamService, type Trip } from '../src/oam/oam.service.js';
import {
  CLIENTS,
  COURIERS,
  DOORS,
  GOODS,
  PARCELS,
  point,
  SHOPS,
  WAITING_SHOP,
  type DemoShop,
} from './demo-data.js';

const DAYS = 30;
/** Commandes par jour, du dimanche au samedi. */
const PER_DAY = [13, 8, 8, 9, 10, 14, 15];
/** Poids de chaque heure : le midi et le soir. */
const HOURS = [0, 0, 0, 0, 0, 0, 1, 3, 4, 4, 5, 9, 14, 12, 6, 4, 4, 5, 8, 13, 12, 7, 3, 1];
const MINUTE = 60_000;

/** Hasard reproductible : le même jeu de données à chaque fois. */
let state = 20261226;
function random(): number {
  state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
  return state / 4_294_967_296;
}
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
const between = (min: number, max: number) => min + random() * (max - min);
function weighted<T>(items: readonly T[], weightOf: (item: T) => number): T {
  let left = random() * items.reduce((sum, item) => sum + weightOf(item), 0);
  return items.find((item) => (left -= weightOf(item)) < 0) ?? items[0]!;
}

// `config` lit d'abord `.env`.
const { DATABASE_URL } = config();
const password = process.env.SEED_PASSWORD;
if (!password || password.length < 8) {
  console.error('Donnez SEED_PASSWORD dans api/.env : le mot de passe des comptes de démonstration.');
  process.exit(1);
}
await migrate(DATABASE_URL);
const { db, pool } = openDatabase(DATABASE_URL);
const oam = new OamService();

/** Le trajet d'un commerce à une porte sert à plusieurs commandes : on le demande une fois. */
const trips = new Map<string, Promise<Trip>>();
function tripFor(from: Point, to: Point, vehicle: VehicleKind): Promise<Trip> {
  const key = JSON.stringify([from, to, vehicle]);
  const known = trips.get(key) ?? oam.trip([from, to], vehicle);
  trips.set(key, known);
  return known;
}

try {
  console.log('Adresses et zones, demandées à OpenAfricaMaps…');
  const doors = await inOrder(DOORS, (at) => oam.describe(point(at)));
  const described = await inOrder([...SHOPS, WAITING_SHOP], async (shop) => ({
    shop,
    place: await oam.describe(point(shop.at)),
    zone: await oam.zone(point(shop.at), shop.zone),
  }));
  const passwordHash = await hashPassword(password);

  await db.transaction(async (tx) => {
    await clear(tx);
    await tx.insert(tariffs).values(DEFAULT_TARIFFS).onConflictDoNothing();
    const person = (role: 'client' | 'courier' | 'merchant' | 'admin') => (name: string, phone: number) => ({
      role,
      name,
      phone: `+223${phone}`,
      passwordHash,
      demo: true,
      createdAt: new Date(Date.now() - between(31, 90) * 86_400_000),
    });

    const [admin] = await tx
      .insert(users)
      .values(person('admin')('Équipe Démo', 20_000_001))
      .returning();
    const clients = await tx
      .insert(users)
      .values(CLIENTS.map((name, index) => person('client')(name, index === 0 ? 20_000_002 : 20_000_100 + index)))
      .returning();
    await tx.insert(addresses).values([
      { userId: clients[0]!.id, label: 'Maison', place: doors[0]!, note: 'Portail bleu, sonner deux fois' },
      { userId: clients[0]!.id, label: 'Bureau', place: doors[4]!, note: 'Deuxième étage' },
    ]);
    const riders = await tx
      .insert(users)
      .values(COURIERS.map(({ name }, index) => person('courier')(name, index === 0 ? 20_000_003 : 20_000_200 + index)))
      .returning();
    await tx.insert(couriers).values(
      COURIERS.map(({ name: _name, at, waiting, simulated, ...vehicle }, index) => ({
        ...vehicle,
        userId: riders[index]!.id,
        licence: `DÉMO-${index + 1}`,
        review: waiting ? ('pending' as const) : ('approved' as const),
        position: point(at),
        simulated: simulated ?? false,
      })),
    );

    const open = [];
    for (const [index, { shop, place, zone }] of described.entries()) {
      const [owner] = await tx
        .insert(users)
        .values(person('merchant')(shop.owner, index === 0 ? 20_000_004 : 20_000_300 + index))
        .returning();
      const [row] = await tx
        .insert(shops)
        .values({
          ownerId: owner!.id,
          name: shop.name,
          kind: shop.kind,
          motif: shop.motif,
          description: shop.about,
          phone: owner!.phone,
          position: point(shop.at),
          place,
          hours: shop.hours,
          prepMinutes: shop.prep,
          zoneMinutes: shop.zone,
          zone,
          review: shop === WAITING_SHOP ? 'pending' : 'approved',
          demo: true,
        })
        .returning();
      const menu = await tx
        .insert(products)
        .values(
          shop.products.map(([name, price, section, weightGrams, motif, description]) => ({
            shopId: row!.id,
            name,
            price,
            section,
            weightGrams,
            motif,
            description,
          })),
        )
        .returning();
      if (shop !== WAITING_SHOP) open.push({ demo: shop, row: row!, menu });
    }

    console.log('Un mois de commandes…');
    const now = Date.now();
    const rows: (typeof orders.$inferInsert)[] = [];
    const events: OrderEventType[][] = [];
    for (let ago = DAYS - 1; ago >= 0; ago -= 1) {
      const midnight = new Date(now - ago * 86_400_000);
      midnight.setUTCHours(0, 0, 0, 0);
      const total = Math.round(PER_DAY[midnight.getUTCDay()]! * between(0.8, 1.2));
      for (let index = 0; index < total; index += 1) {
        const hour = HOURS.indexOf(weighted(HOURS, (weight) => weight));
        const createdAt = new Date(midnight.getTime() + (hour * 60 + between(0, 59)) * MINUTE);
        if (createdAt.getTime() > now - 90 * MINUTE) continue;
        const { order, steps } = await past(createdAt, clients, riders, open, doors);
        rows.push(order);
        events.push(steps);
      }
    }
    const saved = await tx.insert(orders).values(rows).returning();
    await tx.insert(orderEvents).values(
      saved.flatMap((order, index) =>
        events[index]!.map((type, step, all) => ({
          orderId: order.id,
          type,
          at: new Date(
            order.createdAt.getTime() +
              ((order.endedAt!.getTime() - order.createdAt.getTime()) * step) / Math.max(1, all.length - 1),
          ),
        })),
      ),
    );
    await tx.insert(auditLog).values([
      ...described.slice(0, 3).map(({ shop }, index) => ({
        actorId: admin!.id,
        action: 'shop.approved',
        target: shop.name,
        at: new Date(now - (20 - index * 4) * 86_400_000),
      })),
      { actorId: admin!.id, action: 'courier.approved', target: COURIERS[0]!.name, at: new Date(now - 9 * 86_400_000) },
      {
        actorId: admin!.id,
        action: 'tariff.changed',
        target: 'moto',
        details: 'perKm : 125 → 100',
        at: new Date(now - 6 * 86_400_000),
      },
    ]);
    console.log(`${saved.length} commandes, ${open.length} commerces, ${CLIENTS.length} clients, ${COURIERS.length} livreurs.`);
  });
  console.log('Comptes : 20000001 équipe, 20000002 cliente, 20000003 livreur, 20000004 commerçante.');
} finally {
  await pool.end();
}

type User = typeof users.$inferSelect;
interface Open {
  demo: DemoShop;
  row: typeof shops.$inferSelect;
  menu: (typeof products.$inferSelect)[];
}

/** Une commande terminée, telle que l'application l'aurait écrite. */
async function past(createdAt: Date, clients: User[], riders: User[], open: Open[], doors: Place[]) {
  const roll = random();
  const kind: OrderKind = roll < 0.78 ? 'shop' : roll < 0.95 ? 'parcel' : 'goods';
  const client = pick(clients);
  let pickup: Place;
  let dropoff: Place;
  let shop: Open | null = null;
  let items: { productId: string; name: string; unitPrice: number; quantity: number }[] = [];
  let weightGrams: number;
  if (kind === 'shop') {
    shop = weighted(open, (one) => one.demo.weight);
    const { row, menu } = shop;
    pickup = { ...row.place, label: row.name, landmark: row.place.landmark ?? row.place.label };
    // Les plus proches commandent le plus souvent.
    const zone = row.zone!.coordinates[0]!;
    const served = doors.filter((door) => inside(door, zone) && metersBetween(door, row.place) > 100);
    dropoff = weighted(served, (door) => 1 / (800 + metersBetween(door, pickup)) ** 1.6);
    const chosen = [...new Set(Array.from({ length: Math.ceil(random() * 3) }, () => pick(menu)))];
    items = chosen.map((product) => ({
      productId: product.id,
      name: product.name,
      unitPrice: product.price,
      quantity: random() < 0.35 ? 2 : 1,
    }));
    weightGrams = chosen.reduce((sum, product, index) => sum + product.weightGrams * items[index]!.quantity, 0);
  } else {
    pickup = pick(doors);
    dropoff = pick(doors.filter((door) => door !== pickup));
    weightGrams = SIZE_LIMITS[kind === 'parcel' ? 'small' : 'bulky'];
  }
  const tariff = vehiclesFor(DEFAULT_TARIFFS, weightGrams)[0]!;
  const trip = await tripFor(pickup, dropoff, tariff.vehicle);

  const fate = random();
  const status: OrderStatus =
    fate < 0.89 ? 'delivered' : fate < 0.94 && shop ? 'refused' : fate < 0.98 ? 'cancelled' : 'returned';
  const delivered = status === 'delivered' || status === 'returned';
  const able = riders.filter((_, index) => {
    const { vehicle, waiting } = COURIERS[index]!;
    return !waiting && vehicle === tariff.vehicle;
  });
  const courier = delivered ? pick(able) : null;
  const acceptedAt = new Date(createdAt.getTime() + between(1, 4) * MINUTE);
  const readyAt = shop ? new Date(acceptedAt.getTime() + shop.demo.prep * between(0.7, 1.3) * MINUTE) : createdAt;
  const pickedUpAt = new Date(readyAt.getTime() + between(2, 9) * MINUTE);
  const atDoorAt = new Date(pickedUpAt.getTime() + trip.durationSeconds * between(1, 1.4) * 1000);
  const endedAt = delivered ? new Date(atDoorAt.getTime() + between(1, 5) * MINUTE) : new Date(acceptedAt.getTime());

  const steps: OrderEventType[] = ['placed'];
  if (delivered) {
    if (shop) steps.push('accepted', 'ready');
    steps.push('courier_found', 'at_pickup', 'picked_up', 'at_door');
  }
  steps.push(status);

  const order: typeof orders.$inferInsert = {
    code: `D ${String(Math.floor(random() * 1000)).padStart(3, '0')}`,
    kind,
    status,
    search: courier ? 'found' : 'idle',
    clientId: client.id,
    shopId: shop?.row.id,
    courierId: courier?.id,
    recipientName: kind === 'shop' ? null : pick(CLIENTS),
    recipientPhone: kind === 'shop' ? null : '+22320000999',
    pickup,
    pickupPoint: pickup,
    dropoff,
    dropoffPoint: dropoff,
    contents: kind === 'parcel' ? pick(PARCELS) : kind === 'goods' ? pick(GOODS) : null,
    size: sizeOf(weightGrams),
    weightGrams,
    vehicle: tariff.vehicle,
    items,
    itemsTotal: items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    fee: feeFor(tariff, trip.distanceMeters).fee,
    distanceMeters: trip.distanceMeters,
    durationSeconds: trip.durationSeconds,
    route: trip.geometry,
    carRoute: trip.carRoute,
    handoverCode: String(Math.floor(random() * 10_000)).padStart(4, '0'),
    prepMinutes: shop?.demo.prep,
    acceptedAt: shop && delivered ? acceptedAt : null,
    readyAt: delivered ? readyAt : null,
    courierAt: delivered ? acceptedAt : null,
    atPickupAt: delivered ? readyAt : null,
    pickedUpAt: delivered ? pickedUpAt : null,
    atDoorAt: delivered ? atDoorAt : null,
    endedAt,
    reason:
      status === 'refused'
        ? 'Un produit est épuisé.'
        : status === 'cancelled'
          ? 'Annulée par le client.'
          : status === 'returned'
            ? 'Personne n’a répondu.'
            : null,
    // Les deux derniers jours restent à remettre au commerce.
    cashSettledAt:
      status === 'delivered' && shop && endedAt.getTime() < Date.now() - 2 * 86_400_000
        ? new Date(endedAt.getTime() + 5 * 60 * MINUTE)
        : null,
    demo: true,
    createdAt,
  };
  return { order, steps };
}

/** Un compte de démonstration a pu commander ailleurs, ou servir un vrai client : tout ce qui le touche part. */
async function clear(tx: Transaction): Promise<void> {
  const demo = tx.select({ id: users.id }).from(users).where(eq(users.demo, true));
  const demoShops = tx.select({ id: shops.id }).from(shops).where(inArray(shops.ownerId, demo));
  await tx
    .delete(orders)
    .where(
      sql`${inArray(orders.clientId, demo)} or ${inArray(orders.courierId, demo)} or ${inArray(orders.shopId, demoShops)}`,
    );
  await tx.delete(auditLog).where(inArray(auditLog.actorId, demo));
  await tx.update(orderEvents).set({ actorId: null }).where(inArray(orderEvents.actorId, demo));
  await tx.delete(users).where(eq(users.demo, true));
}

/** Le point est dans le contour : on compte les côtés croisés en allant vers l'est. */
function inside({ latitude, longitude }: Point, ring: [number, number][]): boolean {
  let odd = false;
  ring.forEach(([lng, lat], index) => {
    const [beforeLng, beforeLat] = ring[(index + ring.length - 1) % ring.length]!;
    if (lat > latitude === beforeLat > latitude) return;
    if (longitude < ((beforeLng - lng) * (latitude - lat)) / (beforeLat - lat) + lng) odd = !odd;
  });
  return odd;
}

/** Quatre demandes à la fois : le serveur de cartes compte les appels. */
async function inOrder<T, R>(items: readonly T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += 4) {
    results.push(...(await Promise.all(items.slice(start, start + 4).map(work))));
  }
  return results;
}
