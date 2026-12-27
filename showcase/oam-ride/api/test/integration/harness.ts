import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { eq, sql } from 'drizzle-orm';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import type {
  ClientEvents,
  Offer,
  Point,
  Quote,
  Ride,
  ServerEvents,
  Session,
  VehicleKind,
} from '@contract';
import { AppModule } from '../../src/app.module.js';
import { config } from '../../src/config.js';
import type { Database } from '../../src/db/client.js';
import { DB } from '../../src/db/db.module.js';
import { migrate } from '../../src/db/migrate.js';
import { drivers, fares, users } from '../../src/db/schema.js';
import { DEFAULT_FARES } from '../../src/domain/default-fares.js';
import { setup } from '../../src/setup.js';

export const MEDINE: Point = { latitude: 12.6602, longitude: -7.9863 };
export const BOLIBANA: Point = { latitude: 12.6392, longitude: -8.0028 };
export const PASSWORD = 'motdepasse';

let phones = 76_000_000;

export class Person {
  readonly sockets: Socket<ServerEvents, ClientEvents>[] = [];

  constructor(
    readonly world: World,
    public session: Session,
  ) {}

  get id(): string {
    return this.session.user.id;
  }

  async call<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; body: T & { code?: string } }> {
    return this.world.call<T>(method, path, body, this.session.accessToken);
  }

  /** Comme `call`, mais un refus fait échouer le test. */
  async ok<T>(method: string, path: string, body?: unknown): Promise<T> {
    const { status, body: answer } = await this.call<T>(method, path, body);
    if (status >= 400) throw new Error(`${method} ${path} : ${status} ${JSON.stringify(answer)}`);
    return answer;
  }

  async connect(): Promise<Socket<ServerEvents, ClientEvents>> {
    const socket = this.world.socket(this.session.accessToken);
    this.sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.on('connect', resolve);
      socket.on('connect_error', reject);
    });
    return socket;
  }

  quote(from: Point = MEDINE, to: Point = BOLIBANA): Promise<Quote> {
    return this.ok('POST', '/quotes', { from, to });
  }

  async order(kind: VehicleKind = 'moto', note?: string): Promise<Ride> {
    const quote = await this.quote();
    const option = quote.options.find((one) => one.kind === kind)!;
    return this.ok('POST', '/rides', { quoteId: option.id, note });
  }

  async offer(): Promise<Offer> {
    return waitFor(async () => {
      const { offer } = await this.ok<{ offer: Offer | null }>('GET', '/driver/offer');
      return offer;
    });
  }
}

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
    await this.db.execute(sql`truncate users, rides, quotes, fares, audit_log cascade`);
    await this.db.insert(fares).values(DEFAULT_FARES);
  }

  async close(): Promise<void> {
    await this.app.close();
  }

  async call<T = unknown>(method: string, path: string, body?: unknown, token?: string) {
    const response = await fetch(`${this.url}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as T & { code?: string } };
  }

  socket(token?: string): Socket<ServerEvents, ClientEvents> {
    return io(this.url, { transports: ['websocket'], auth: { token }, reconnection: false, forceNew: true });
  }

  async client(name = 'Awa Test'): Promise<Person> {
    const { body } = await this.call<Session>('POST', '/auth/register', {
      name,
      phone: String(++phones),
      password: PASSWORD,
    });
    return new Person(this, body);
  }

  /** Un chauffeur validé et en ligne, près du marché de Médine. */
  async driver(
    kind: VehicleKind = 'moto',
    at: Point | null = { latitude: MEDINE.latitude + 0.003, longitude: MEDINE.longitude },
  ): Promise<Person> {
    const { body } = await this.call<Session>('POST', '/auth/register-driver', {
      name: 'Bakary Test',
      phone: String(++phones),
      password: PASSWORD,
      licence: 'ML-1',
      vehicle: { kind, model: 'Boxer', color: 'Noire', plate: `T ${phones}` },
    });
    const driver = new Person(this, body);
    if (at) {
      await this.db.update(drivers).set({ review: 'approved' }).where(eq(drivers.userId, driver.id));
      await driver.ok('PUT', '/driver/online', { online: true, position: at });
    }
    return driver;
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
}

export async function waitFor<T>(
  read: () => Promise<T | null | undefined | false>,
  timeout = 8_000,
): Promise<T> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error('Délai dépassé.');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** Le prochain message d'un type, ou une erreur. */
export function next<E extends keyof ServerEvents>(
  socket: Socket<ServerEvents, ClientEvents>,
  event: E,
  match: (payload: Parameters<ServerEvents[E]>[0]) => boolean = () => true,
): Promise<Parameters<ServerEvents[E]>[0]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`« ${event} » n'est pas venu.`)), 8_000);
    const listen = (payload: Parameters<ServerEvents[E]>[0]) => {
      if (!match(payload)) return;
      clearTimeout(timer);
      socket.off(event, listen as never);
      resolve(payload);
    };
    socket.on(event, listen as never);
  });
}
