import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { eq, sql } from 'drizzle-orm';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import type {
  ApiFailure,
  ClientEvents,
  Order,
  OwnShop,
  Point,
  Product,
  Quote,
  ServerEvents,
  Session,
  SizeClass,
  Tour,
  VehicleKind,
} from '@contract';
import { AppModule } from '../../src/app.module.js';
import { config } from '../../src/config.js';
import type { Database } from '../../src/db/client.js';
import { DB } from '../../src/db/db.module.js';
import { migrate } from '../../src/db/migrate.js';
import { couriers, orders, shops, tariffs, users } from '../../src/db/schema.js';
import { DEFAULT_TARIFFS } from '../../src/domain/load.js';
import { setup } from '../../src/setup.js';

export const MEDINE: Point = { latitude: 12.6602, longitude: -7.9863 };
export const BOLIBANA: Point = { latitude: 12.6392, longitude: -8.0028 };
export const HIPPODROME: Point = { latitude: 12.6655, longitude: -7.9722 };
export const BADALABOUGOU: Point = { latitude: 12.6169, longitude: -7.9908 };
/** Hors de Bamako. */
export const SEGOU: Point = { latitude: 13.4317, longitude: -6.2158 };
export const PASSWORD = 'motdepasse';

type LiveSocket = Socket<ServerEvents, ClientEvents>;
let phones = 76_000_000;

export class Person {
  constructor(
    readonly world: World,
    public session: Session,
  ) {}

  get id(): string {
    return this.session.user.id;
  }

  async call<T = unknown>(method: string, path: string, body?: unknown) {
    return this.world.call<T>(method, path, body, this.session.accessToken);
  }

  /** Comme `call`, mais un refus fait échouer le test. */
  async ok<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
    const { status, body: answer } = await this.call<T>(method, path, body);
    if (status >= 400) throw new Error(`${method} ${path} : ${status} ${JSON.stringify(answer)}`);
    return answer;
  }

  /** Le code d'erreur attendu, avec son statut : « 409 SHOP_CLOSED ». */
  async refused(method: string, path: string, body?: unknown): Promise<string> {
    const { status, body: answer } = await this.call(method, path, body);
    return `${status} ${answer?.code ?? 'accepté'}`;
  }

  async connect(): Promise<LiveSocket> {
    const socket = this.world.socket(this.session.accessToken);
    await new Promise<void>((resolve, reject) => {
      socket.on('connect', resolve);
      socket.on('connect_error', reject);
    });
    return socket;
  }
}

export class Client extends Person {
  basket(shop: OwnShop, to: Point = BOLIBANA, quantity = 1): Promise<Quote> {
    return this.ok('POST', '/quotes', {
      kind: 'shop',
      shopId: shop.id,
      items: [{ productId: shop.products[0]!.id, quantity }],
      dropoff: { ...to, note: 'Portail bleu' },
    });
  }

  async order(shop: OwnShop, to?: Point, quantity?: number): Promise<Order> {
    const quote = await this.basket(shop, to, quantity);
    return this.ok('POST', '/orders', { quoteId: quote.options[0]!.id });
  }

  async send(
    from: Point,
    to: Point,
    { size = 'small', payer = 'recipient', vehicle }: {
      size?: SizeClass;
      payer?: 'sender' | 'recipient';
      vehicle?: VehicleKind;
    } = {},
  ): Promise<Order> {
    const quote = await this.ok<Quote>('POST', '/quotes', { kind: 'parcel', pickup: from, dropoff: to, size });
    const option = quote.options.find((one) => !vehicle || one.vehicle === vehicle)!;
    return this.ok('POST', '/orders', {
      quoteId: option.id,
      contents: 'Un pagne',
      payer,
      recipient: { name: 'Fanta Test', phone: '66000001' },
    });
  }

  read(order: Order): Promise<Order> {
    return this.ok('GET', `/orders/${order.id}`);
  }
}

export class Courier extends Person {
  act(order: Order, action: string, body?: unknown): Promise<Tour> {
    return this.ok('POST', `/courier/orders/${order.id}/${action}`, body);
  }

  tour(): Promise<Tour> {
    return this.ok('GET', '/courier/tour');
  }

  move(at: Point): Promise<{ saved: number }> {
    const now = Date.now();
    return this.ok('POST', '/courier/positions', { sentAt: now, points: [{ ...at, at: now }] });
  }
}

export class Merchant extends Person {
  shop!: OwnShop;
}

const ALWAYS = Array.from({ length: 7 }, () => [{ from: '00:00', to: '00:00' }]);

export class World {
  private constructor(
    readonly app: NestExpressApplication,
    readonly db: Database,
    readonly url: string,
  ) {}

  static async open(): Promise<World> {
    await migrate(config().DATABASE_URL);
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = setup(module.createNestApplication<NestExpressApplication>());
    await app.listen(0);
    const { port } = app.getHttpServer().address() as AddressInfo;
    const world = new World(app, app.get<Database>(DB), `http://127.0.0.1:${port}`);
    await world.reset();
    return world;
  }

  async reset(): Promise<void> {
    await this.db.execute(sql`truncate users, shops, orders, quotes, tariffs, audit_log cascade`);
    await this.db.insert(tariffs).values(DEFAULT_TARIFFS);
  }

  async close(): Promise<void> {
    await this.app.close();
  }

  async call<T = unknown>(method: string, path: string, body?: unknown, token?: string) {
    const isFile = Buffer.isBuffer(body);
    const response = await fetch(`${this.url}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': isFile ? 'image/png' : 'application/json' }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : isFile ? new Blob([Buffer.from(body)]) : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as T & Partial<ApiFailure> };
  }

  socket(token?: string): LiveSocket {
    return io(this.url, { transports: ['websocket'], auth: { token }, reconnection: false, forceNew: true });
  }

  async client(name = 'Awa Test'): Promise<Client> {
    return new Client(this, await this.register('/auth/register', { name }));
  }

  /** Un livreur validé et en ligne, près du marché de Médine. */
  async courier(
    vehicle: VehicleKind = 'moto',
    at: Point | null = { latitude: MEDINE.latitude + 0.003, longitude: MEDINE.longitude },
  ): Promise<Courier> {
    const session = await this.register('/auth/register-courier', {
      name: 'Bakary Test',
      vehicle,
      model: 'Boxer',
      plate: `T ${phones + 1}`,
      licence: 'ML-1',
    });
    const courier = new Courier(this, session);
    if (at) {
      await this.db.update(couriers).set({ review: 'approved' }).where(eq(couriers.userId, courier.id));
      await courier.ok('PUT', '/courier/online', { online: true, position: at });
    }
    return courier;
  }

  /** Un commerce validé, ouvert, avec deux produits. */
  async merchant(at: Point = MEDINE, name = 'Chez Test', prices = [1500, 500]): Promise<Merchant> {
    const merchant = new Merchant(this, await this.register('/auth/register-merchant', { name: 'Oumou Test' }));
    await merchant.ok('PUT', '/merchant/shop', shopInput(at, name));
    for (const [index, price] of prices.entries()) {
      await merchant.ok<Product>('POST', '/merchant/products', {
        name: index === 0 ? 'Riz au gras' : `Produit ${index}`,
        price,
        section: 'Plats',
        weightGrams: 600,
        motif: 'rice',
      });
    }
    await this.db.update(shops).set({ review: 'approved' }).where(eq(shops.ownerId, merchant.id));
    merchant.shop = (await merchant.ok<{ shop: OwnShop }>('GET', '/merchant/shop')).shop;
    return merchant;
  }

  async admin(): Promise<Person> {
    const person = await this.client('Admin Test');
    await this.db.update(users).set({ role: 'admin' }).where(eq(users.id, person.id));
    const { body } = await this.call<Session>('POST', '/auth/login', {
      phone: person.session.user.phone,
      password: PASSWORD,
    });
    return new Person(this, body);
  }

  async secretOf(order: Order): Promise<string> {
    const [row] = await this.db
      .select({ code: orders.handoverCode })
      .from(orders)
      .where(eq(orders.id, order.id));
    return row!.code;
  }

  private async register(path: string, account: Record<string, unknown>): Promise<Session> {
    const { status, body } = await this.call<Session>('POST', path, {
      phone: String(++phones),
      password: PASSWORD,
      ...account,
    });
    if (status !== 201) throw new Error(`${path} : ${status} ${JSON.stringify(body)}`);
    return body;
  }
}

export const shopInput = (at: Point, name = 'Chez Test') => ({
  name,
  kind: 'restaurant',
  motif: 'rice',
  description: 'Riz et sauces',
  phone: '70000001',
  spot: at,
  hours: ALWAYS,
  prepMinutes: 15,
  zoneMinutes: 30,
});

export async function waitFor<T>(
  read: () => Promise<T | null | undefined | false>,
  timeout = 12_000,
): Promise<T> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error('Délai dépassé.');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** Le prochain message d'un type, ou une erreur. À poser avant ce qui le provoque. */
export function next<E extends keyof ServerEvents>(
  socket: LiveSocket,
  event: E,
  match: (payload: Parameters<ServerEvents[E]>[0]) => boolean = () => true,
): Promise<Parameters<ServerEvents[E]>[0]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`« ${event} » n'est pas venu.`)), 10_000);
    const listen = (payload: Parameters<ServerEvents[E]>[0]) => {
      if (!match(payload)) return;
      clearTimeout(timer);
      socket.off(event, listen as never);
      resolve(payload);
    };
    socket.on(event, listen as never);
  });
}
