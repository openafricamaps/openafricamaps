import { count, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PositionBatch, Ride } from '@contract';
import { drivers, positions } from '../../src/db/schema.js';
import { MEDINE, next, World, type Person } from './harness.js';

let world: World;
beforeAll(async () => {
  world = await World.open();
});
beforeEach(() => world.reset());
afterAll(() => world.close());

type Live = Awaited<ReturnType<Person['connect']>>;
const send = (socket: Live, batch: unknown) =>
  new Promise<{ ok: boolean; saved?: number; code?: string }>((resolve) =>
    socket.emit('positions', batch as PositionBatch, resolve),
  );
const batch = (count: number, at = Date.now()): PositionBatch => ({
  sentAt: at,
  points: Array.from({ length: count }, (_, index) => ({
    latitude: MEDINE.latitude + index / 10_000,
    longitude: MEDINE.longitude,
    accuracy: 6,
    at: at - (count - 1 - index) * 1_000,
  })),
});

describe('entrée', () => {
  it('refuse sans jeton, avec un faux jeton, ou un compte suspendu', async () => {
    const [admin, client] = await Promise.all([world.admin(), world.client()]);
    const refusal = (token?: string) =>
      new Promise<string>((resolve) =>
        world.socket(token).on('connect_error', (error) => resolve(error.message)),
      );
    expect(await refusal()).toBe('SIGNED_OUT');
    expect(await refusal('faux')).toBe('TOKEN_EXPIRED');
    const socket = await client.connect();
    const cut = new Promise((resolve) => socket.on('disconnect', resolve));
    await admin.ok('PUT', `/admin/users/${client.id}/suspension`, { suspended: true });
    await cut;
    expect(await refusal(client.session.accessToken)).toBe('SUSPENDED');
  });
});

describe('positions', () => {
  it('n’accepte que celles d’un chauffeur', async () => {
    const client = await world.client();
    expect(await send(await client.connect(), batch(1))).toEqual({ ok: false, code: 'FORBIDDEN' });
  });

  it('garde une file renvoyée deux fois une seule fois', async () => {
    const driver = await world.driver();
    const socket = await driver.connect();
    const queue = batch(30);
    expect(await send(socket, queue)).toEqual({ ok: true, saved: 30 });
    // La réponse s'est perdue : le téléphone renvoie tout, avec une position de plus.
    const again = { ...queue, points: [...queue.points, { ...MEDINE, at: queue.sentAt + 1_000 }] };
    expect(await send(socket, { ...again, sentAt: queue.sentAt + 1_000 })).toEqual({ ok: true, saved: 1 });
    const [total] = await world.db
      .select({ value: count() })
      .from(positions)
      .where(eq(positions.driverId, driver.id));
    expect(total!.value).toBe(31);
  });

  it('corrige l’horloge d’un téléphone mal réglé', async () => {
    const driver = await world.driver();
    const socket = await driver.connect();
    // Trois heures d'avance.
    await send(socket, batch(5, Date.now() + 3 * 3_600_000));
    const [row] = await world.db.select().from(drivers).where(eq(drivers.userId, driver.id));
    expect(Math.abs(row!.positionAt!.getTime() - Date.now())).toBeLessThan(5_000);
  });

  it('refuse un lot incorrect', async () => {
    const socket = await (await world.driver()).connect();
    expect(await send(socket, { sentAt: 1, points: [] })).toMatchObject({ code: 'INVALID_INPUT' });
    expect(await send(socket, 'n’importe quoi')).toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('montre le chauffeur à son client, et à personne d’autre', async () => {
    const [client, stranger, driver] = await Promise.all([
      world.client(),
      world.client(),
      world.driver(),
    ]);
    const [mine, theirs, road] = await Promise.all([
      client.connect(),
      stranger.connect(),
      driver.connect(),
    ]);
    const leaks: unknown[] = [];
    theirs.onAny((...event) => leaks.push(event));

    // Libre, il n'est montré à personne.
    let seen = 0;
    mine.on('position', () => (seen += 1));
    await send(road, batch(1));
    expect(seen).toBe(0);

    const ride = await client.order();
    const offer = await driver.offer();
    await driver.ok<Ride>('POST', `/driver/offers/${offer.id}/accept`);
    const moved = next(mine, 'position');
    await send(road, batch(1, Date.now() + 10));
    expect(await moved).toMatchObject({ rideId: ride.id, position: { longitude: MEDINE.longitude } });
    expect(leaks).toEqual([]);
  });

  it('envoie la flotte à la console seulement', async () => {
    const [admin, driver] = await Promise.all([world.admin(), world.driver()]);
    const [console, road] = await Promise.all([admin.connect(), driver.connect()]);
    let leaked = false;
    road.on('fleet', () => (leaked = true));
    const fleet = await next(console, 'fleet');
    expect(fleet).toMatchObject([{ id: driver.id, ride: null }]);
    expect(leaked).toBe(false);
  });
});
