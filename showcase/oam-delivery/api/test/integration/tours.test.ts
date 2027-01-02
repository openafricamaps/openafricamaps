import { OamClient } from '@openafricamaps/sdk';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Order, Point, Tour } from '@contract';
import { config } from '../../src/config.js';
import { tours } from '../../src/db/schema.js';
import { OamService } from '../../src/oam/oam.service.js';
import { BADALABOUGOU, BOLIBANA, HIPPODROME, MEDINE, World, type Client, type Courier } from './harness.js';

/** Trois clients autour de Médine, donnés dans un ordre qui fait zigzaguer. */
const DOORS: Point[] = [
  BADALABOUGOU,
  { latitude: 12.6655, longitude: -7.9722 },
  { latitude: 12.6452, longitude: -7.9922 },
  { latitude: 12.6702, longitude: -7.9612 },
];

let world: World;
let client: Client;
let courier: Courier;

beforeAll(async () => {
  world = await World.open();
});
afterAll(() => world.close());
beforeEach(async () => {
  await world.reset();
  [client, courier] = await Promise.all([world.client(), world.courier()]);
});

/** Le service de cartes tombe, sans toucher au vrai. */
function breakMaps(): () => void {
  const service = world.app.get<{ oam: OamClient }>(OamService);
  const real = service.oam;
  service.oam = new OamClient({ baseUrl: 'http://127.0.0.1:9/v1', timeoutMs: 500, maxRetries: 0 });
  return () => {
    service.oam = real;
  };
}

const idsOf = (tour: Tour) => tour.stops.map((stop) => stop.id);
const secondsOf = (tour: Tour) => tour.stops.reduce((sum, stop) => sum + stop.legSeconds!, 0);

describe('une tournée', () => {
  it('prend au commerce une seule fois, puis livre au plus court', async () => {
    const merchant = await world.merchant();
    const orders: Order[] = [];
    for (const door of DOORS) orders.push(await client.order(merchant.shop, door));
    for (const order of orders) {
      await merchant.ok('POST', `/merchant/orders/${order.id}/accept`, { prepMinutes: 0 });
      await courier.act(order, 'take');
    }
    const tour = await courier.tour();
    expect(tour.stops).toHaveLength(5);
    expect(tour.stops[0]).toMatchObject({ kind: 'pickup', contact: { name: 'Chez Test' } });
    expect(tour.stops[0]!.orders).toHaveLength(4);
    expect(tour.route!.coordinates.length).toBeGreaterThan(50);

    // La meilleure durée, trouvée à la main sur la matrice du même serveur.
    const oam = new OamClient({ baseUrl: config().OAM_URL, apiKey: config().OAM_API_KEY });
    const start = { latitude: MEDINE.latitude + 0.003, longitude: MEDINE.longitude };
    const { data } = await oam.matrix({ origins: [start, MEDINE, ...DOORS], mode: 'motorcycle' });
    const best = Math.min(
      ...permutations([2, 3, 4, 5]).map((order) =>
        [1, ...order].reduce((sum, stop, index, all) => sum + data.durations[index ? all[index - 1]! : 0]![stop]!, 0),
      ),
    );
    expect(secondsOf(tour)).toBeGreaterThan(best * 0.97);
    expect(secondsOf(tour)).toBeLessThan(best * 1.03);
    // Les heures d'arrivée se suivent.
    const times = tour.stops.map((stop) => new Date(stop.arriveAt!).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('passe au départ avant l’arrivée, même quand l’arrivée est plus près', async () => {
    // Le livreur est à côté du client, et le colis attend de l'autre côté du fleuve.
    const near = { latitude: MEDINE.latitude + 0.004, longitude: MEDINE.longitude + 0.001 };
    const first = await client.send(BADALABOUGOU, near);
    const second = await client.send(BOLIBANA, HIPPODROME);
    await courier.act(first, 'take');
    const tour = await courier.act(second, 'take');
    const ids = idsOf(tour);
    for (const order of [first, second]) {
      expect(ids.indexOf(`pickup:${order.id}`)).toBeLessThan(ids.indexOf(`dropoff:${order.id}`));
    }
    // Sans `before`, `optimize` passerait chez le client les mains vides.
    expect(tour.method).toBe('optimize');
  });

  it('se raccourcit à chaque arrêt, et finit vide', async () => {
    const one = await client.send(MEDINE, BOLIBANA, { payer: 'sender' });
    const two = await client.send(HIPPODROME, BADALABOUGOU);
    await courier.act(one, 'take');
    let tour = await courier.act(two, 'take');
    expect(tour.stops).toHaveLength(4);
    let guard = 0;
    while (tour.stops.length > 0 && guard < 10) {
      guard += 1;
      const [stop] = tour.stops;
      const order = [one, two].find((each) => each.id === stop!.orders[0]!.id)!;
      const before = tour.stops.length;
      await courier.move(stop!.place);
      if (stop!.kind === 'pickup') {
        // Un colis payé au départ ne se paie pas une deuxième fois.
        expect(stop!.collect).toBe(order === one ? one.fee : 0);
        const waiting = await courier.act(order, 'at-pickup');
        expect(waiting.stops[0]).toMatchObject({ id: stop!.id, arrived: true });
        tour = await courier.act(order, 'pick-up');
      } else {
        expect(stop!.collect).toBe(order === one ? 0 : two.fee);
        await courier.act(order, 'at-door');
        tour = await courier.act(order, 'deliver', { code: await world.secretOf(order) });
      }
      expect(tour.stops).toHaveLength(before - 1);
    }
    expect(tour.stops).toEqual([]);
  });

  it('dit au client combien d’arrêts passent avant lui', async () => {
    const other = await world.client('Autre');
    const mine = await client.send(MEDINE, BADALABOUGOU);
    const theirs = await other.send(MEDINE, { latitude: 12.6452, longitude: -7.9922 });
    await courier.act(mine, 'take');
    await courier.act(theirs, 'take');
    const seen = await client.read(mine);
    const tour = await courier.tour();
    expect(seen.eta?.stopsBefore).toBe(idsOf(tour).indexOf(`dropoff:${mine.id}`));
    // Rien de l'autre client ne passe.
    expect(JSON.stringify(seen)).not.toContain(theirs.id);
  });

  it('corrige les heures quand le livreur roule', async () => {
    const order = await client.send(MEDINE, BADALABOUGOU);
    for (const action of ['take', 'at-pickup', 'pick-up']) await courier.act(order, action);
    await world.db
      .update(tours)
      .set({ computedAt: new Date(Date.now() - 60_000) })
      .where(eq(tours.courierId, courier.id));
    const before = (await courier.tour()).stops[0]!;
    await courier.move({ latitude: 12.63, longitude: -7.992 });
    const after = (await courier.tour()).stops[0]!;
    expect(after.id).toBe(before.id);
    expect(after.legSeconds).toBeLessThan(before.legSeconds!);
  });

  it('se guide vers un arrêt de la tournée, et nulle part ailleurs', async () => {
    const order = await client.send(MEDINE, BOLIBANA);
    await courier.act(order, 'take');
    const { data } = await courier.ok<{ data: { routes: { legs: { maneuvers: { instruction?: string }[] }[] }[] } }>(
      'POST',
      '/courier/navigation',
      { stopId: `pickup:${order.id}`, from: HIPPODROME },
    );
    expect(data.routes[0]!.legs[0]!.maneuvers.length).toBeGreaterThan(1);
    expect(
      await courier.refused('POST', '/courier/navigation', { stopId: 'dropoff:autre', from: MEDINE }),
    ).toBe('404 NOT_FOUND');
  });
});

describe('quand le service de cartes est en panne', () => {
  it('ne calcule aucun prix, et le dit', async () => {
    const repair = breakMaps();
    try {
      const refused = await client.refused('POST', '/quotes', {
        kind: 'parcel',
        pickup: MEDINE,
        dropoff: BOLIBANA,
        size: 'small',
      });
      expect(refused).toBe('503 MAPS_UNAVAILABLE');
    } finally {
      repair();
    }
  });

  it('range les arrêts à vol d’oiseau, sans inventer de durée', async () => {
    const one = await client.send(MEDINE, BOLIBANA);
    const two = await client.send(HIPPODROME, BADALABOUGOU);
    const repair = breakMaps();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const board = await courier.ok<{ approachSeconds: number | null }[]>('GET', '/courier/available');
      expect(board.map((offer) => offer.approachSeconds)).toEqual([null, null]);
      await courier.act(one, 'take');
      const tour = await courier.act(two, 'take');
      expect(tour.method).toBe('distance');
      expect(tour.route).toBeNull();
      expect(tour.stops.every((stop) => stop.arriveAt === null && stop.legSeconds === null)).toBe(true);
      const ids = idsOf(tour);
      expect(ids.indexOf(`pickup:${one.id}`)).toBeLessThan(ids.indexOf(`dropoff:${one.id}`));
      expect((await client.read(one)).eta).toBeNull();
    } finally {
      warn.mockRestore();
      repair();
    }
    // Le service revenu, un simple recalcul remet les durées.
    expect((await courier.ok<Tour>('POST', '/courier/tour')).method).not.toBe('distance');
  });
});

function permutations(items: number[]): number[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]),
  );
}
