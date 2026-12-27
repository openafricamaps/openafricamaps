/**
 * Des livreurs de démonstration qui travaillent : `pnpm simulate`.
 *
 * Ils passent par l'API publique, comme de vrais téléphones, et suivent les
 * routes d'OpenAfricaMaps. L'interface les annonce « Simulation ». Avec `--busy`,
 * des clients de démonstration commandent aussi, et les commerces de démonstration
 * répondent, sauf celui du compte 20000004, laissé au comptoir.
 *
 *   pnpm simulate                 les livreurs seulement
 *   pnpm simulate --busy          clients et commerces compris
 *   pnpm simulate --speed 4       quatre fois plus vite que la vraie vie
 *   pnpm simulate --minutes 5     s'arrête seul
 */
import { and, eq, like, ne } from 'drizzle-orm';
import { parseArgs } from 'node:util';
import type { AvailableOrder, Order, Page, Point, Quote, Session, Shop, ShopCard, Tour } from '@contract';
import { config } from '../src/config.js';
import { openDatabase } from '../src/db/client.js';
import { couriers, orders, users } from '../src/db/schema.js';
import { metersBetween } from '../src/domain/geometry.js';
import { DOORS, point } from './demo-data.js';

const { values } = parseArgs({
  options: {
    busy: { type: 'boolean', default: false },
    speed: { type: 'string', default: '1' },
    minutes: { type: 'string' },
    api: { type: 'string' },
  },
});
const speed = Math.max(0.5, Math.min(20, Number(values.speed) || 1));
const { DATABASE_URL, PORT } = config();
const password = process.env.SEED_PASSWORD;
const api = values.api ?? `http://localhost:${PORT}`;
/** 25 km/h : une moto dans Bamako. */
const METERS_PER_SECOND = 7;
const { db, pool } = openDatabase(DATABASE_URL);

let stopping = false;
process.on('SIGINT', () => {
  stopping = true;
  console.log('Fin de la simulation…');
});

if (values.minutes) {
  setTimeout(() => (stopping = true), Number(values.minutes) * 60_000).unref();
}

const sleep = (seconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, (seconds * 1000) / speed));

class Account {
  private session!: Session;

  constructor(
    readonly phone: string,
    readonly name: string,
  ) {}

  async open(): Promise<this> {
    this.session = await this.send<Session>('POST', '/auth/login', { phone: this.phone, password });
    return this;
  }

  async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (this.session.accessExpiresAt < Date.now() + 60_000) {
      this.session = await this.send('POST', '/auth/refresh', { refreshToken: this.session.refreshToken });
    }
    return this.send<T>(method, path, body, this.session.accessToken);
  }

  private async send<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
    const response = await fetch(`${api}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    const answer: unknown = text ? JSON.parse(text) : null;
    if (!response.ok) {
      const { code, message } = answer as { code: string; message: string };
      throw new Error(`${path} : ${code} ${message}`);
    }
    return answer as T;
  }
}

async function ride(account: Account, start: Point): Promise<void> {
  let here = start;
  await account.call('PUT', '/courier/online', { online: true, position: here });
  const report = async (at: Point, heading: number | null = null) => {
    here = at;
    const now = Date.now();
    await account.call('POST', '/courier/positions', {
      sentAt: now,
      points: [{ ...at, heading, speed: heading === null ? 0 : METERS_PER_SECOND, at: now }],
    });
  };

  while (!stopping) {
    try {
      const tour = await account.call<Tour>('GET', '/courier/tour');
      const [stop] = tour.stops;
      if (!stop) {
        await report(here);
        const [offer] = await account.call<AvailableOrder[]>('GET', '/courier/available');
        // Une personne lit l'offre avant d'appuyer.
        await sleep(offer ? 4 + Math.random() * 5 : 6);
        if (offer) {
          await account.call('POST', `/courier/orders/${offer.orderId}/take`);
          console.log(`${account.name} prend ${offer.code} (${offer.title})`);
        }
        continue;
      }
      if (!stop.arrived) {
        const line = tour.route?.coordinates.map(([longitude, latitude]) => ({ latitude, longitude })) ?? [];
        await follow(line, here, stop.place, report);
      }
      for (const order of stop.orders) await serve(account, stop.kind, order, report, () => here);
    } catch (error) {
      console.log(`${account.name} : ${error instanceof Error ? error.message : String(error)}`);
      await sleep(5);
    }
  }
  await account.call('PUT', '/courier/online', { online: false }).catch(() => undefined);
}

async function serve(
  account: Account,
  kind: 'pickup' | 'dropoff',
  order: Tour['stops'][number]['orders'][number],
  report: (at: Point) => Promise<void>,
  here: () => Point,
): Promise<void> {
  const path = `/courier/orders/${order.id}`;
  if (kind === 'pickup') {
    await account.call('POST', `${path}/at-pickup`);
    for (let waited = 0; waited < 60 && !stopping; waited += 1) {
      const { status } = await account.call<Order>('GET', path);
      if (status !== 'preparing') break;
      await report(here());
      await sleep(10);
    }
    await sleep(8);
    await account.call('POST', `${path}/pick-up`);
    return;
  }
  await account.call('POST', `${path}/at-door`);
  await sleep(10);
  // Un vrai livreur demande le code au client. Ici, on le lit dans la base de démonstration.
  const [row] = await db.select({ code: orders.handoverCode }).from(orders).where(eq(orders.id, order.id));
  await account.call('POST', `${path}/deliver`, { code: row!.code });
  console.log(`${account.name} remet ${order.code}`);
}

/** Roule le long de la route rendue par OpenAfricaMaps, jusqu'à l'arrêt. */
async function follow(
  line: Point[],
  from: Point,
  to: Point,
  report: (at: Point, heading: number) => Promise<void>,
): Promise<void> {
  // Une position par seconde au plus, quelle que soit la vitesse : l'API compte les appels.
  const seconds = Math.max(2, speed);
  let here = from;
  let budget = METERS_PER_SECOND * seconds;
  for (const target of [...line, to]) {
    for (let left = metersBetween(here, target); left > 0.5 && !stopping; left = metersBetween(here, target)) {
      const share = Math.min(1, budget / left);
      const heading = bearing(here, target);
      budget -= left * share;
      here = {
        latitude: here.latitude + (target.latitude - here.latitude) * share,
        longitude: here.longitude + (target.longitude - here.longitude) * share,
      };
      if (budget > 0.5) continue;
      await report(here, heading);
      await sleep(seconds);
      budget = METERS_PER_SECOND * seconds;
    }
    if (metersBetween(here, to) < 25) break;
  }
  await report(to, 0);
}

function bearing(a: Point, b: Point): number {
  const x = (b.longitude - a.longitude) * Math.cos((a.latitude * Math.PI) / 180);
  const y = b.latitude - a.latitude;
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}

async function shopping(clients: Account[]): Promise<void> {
  while (!stopping) {
    await sleep(25 + Math.random() * 40);
    const client = clients[Math.floor(Math.random() * clients.length)]!;
    const door = point(DOORS[Math.floor(Math.random() * DOORS.length)]!);
    try {
      const near = `latitude=${door.latitude}&longitude=${door.longitude}`;
      const cards = await client.call<ShopCard[]>('GET', `/shops?${near}&open=1&delivering=1`);
      const card = cards.filter((one) => one.demo)[Math.floor(Math.random() * Math.min(5, cards.length))];
      if (!card) continue;
      const shop = await client.call<Shop>('GET', `/shops/${card.id}`);
      const products = shop.products.filter((one) => one.available).sort(() => Math.random() - 0.5);
      const quote = await client.call<Quote>('POST', '/quotes', {
        kind: 'shop',
        shopId: shop.id,
        items: products.slice(0, 1 + Math.floor(Math.random() * 3)).map(({ id }) => ({ productId: id, quantity: 1 })),
        dropoff: door,
      });
      const order = await client.call<Order>('POST', '/orders', { quoteId: quote.options[0]!.id });
      console.log(`${client.name} commande ${order.code} chez ${shop.name}`);
    } catch (error) {
      console.log(`${client.name} : ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

async function cook(merchant: Account): Promise<void> {
  while (!stopping) {
    await sleep(6);
    const live = await merchant.call<Order[]>('GET', '/merchant/orders/live').catch(() => []);
    for (const order of live) {
      const path = `/merchant/orders/${order.id}`;
      const done = order.readyAt !== null && new Date(order.readyAt).getTime() < Date.now();
      if (order.status === 'placed') await merchant.call('POST', `${path}/accept`, { prepMinutes: Math.ceil(6 / speed) }).catch(() => undefined);
      if (order.status === 'preparing' && done) await merchant.call('POST', `${path}/ready`).catch(() => undefined);
    }
    const owed = await merchant.call<Page<{ id: string }>>('GET', '/merchant/orders?owed=1&limit=5').catch(() => null);
    const [oldest] = owed?.rows ?? [];
    if (oldest && Math.random() < 0.1) await merchant.call('POST', `/merchant/orders/${oldest.id}/settle`).catch(() => undefined);
  }
}

try {
  if (!password) throw new Error('Donnez SEED_PASSWORD dans api/.env.');
  const riders = await db
    .select({ phone: users.phone, name: users.name, position: couriers.position })
    .from(couriers)
    .innerJoin(users, eq(users.id, couriers.userId))
    .where(and(eq(couriers.simulated, true), eq(users.demo, true)));
  if (riders.length === 0) throw new Error('Aucun livreur simulé : lancez d’abord `pnpm db:seed`.');
  const people = (role: 'client' | 'merchant', prefix: string) =>
    db
      .select({ phone: users.phone, name: users.name })
      .from(users)
      .where(and(eq(users.role, role), eq(users.demo, true), like(users.phone, prefix), ne(users.phone, '+22320000004')));

  const jobs = riders.map(async ({ phone, name, position }) =>
    ride(await new Account(phone, name).open(), position!),
  );
  if (values.busy) {
    const clients = await Promise.all(
      (await people('client', '+223200001%')).map(({ phone, name }) => new Account(phone, name).open()),
    );
    jobs.push(shopping(clients));
    for (const { phone, name } of await people('merchant', '+223200003%')) {
      jobs.push(new Account(phone, name).open().then(cook));
    }
  }
  console.log(`${riders.length} livreurs simulés sur ${api}, vitesse ×${speed}. Ctrl+C pour arrêter.`);
  await Promise.all(jobs);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
