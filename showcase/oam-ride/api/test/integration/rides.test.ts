import { OamClient } from '@openafricamaps/sdk';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AdminRide, AuditEntry, Earnings, Fare, FareRule, Page, Point, Quote, Ride, RideSummary, Stats } from '@contract';
import { config } from '../../src/config.js';
import { migrate } from '../../src/db/migrate.js';
import { fares, offers, rides } from '../../src/db/schema.js';
import { DEFAULT_FARES } from '../../src/domain/default-fares.js';
import { metersBetween } from '../../src/domain/track.js';
import { OamService } from '../../src/oam/oam.service.js';
import { BOLIBANA, MEDINE, next, waitFor, World, type Person } from './harness.js';

let world: World;
beforeAll(async () => {
  world = await World.open();
});
beforeEach(() => world.reset());
afterAll(() => world.close());

/**
 * Envoie les positions d'un trajet que le chauffeur vient de rouler, deux par
 * seconde. Le départ est reculé d'autant : personne n'attend la fin du trajet.
 */
async function drive(driver: Person, rideId: string, line: [number, number][]): Promise<void> {
  const path = every(line.map(([longitude, latitude]) => ({ latitude, longitude })), 16);
  const now = Date.now();
  const start = now - path.length * 500;
  await world.db.update(rides).set({ startedAt: new Date(start - 1_000) }).where(eq(rides.id, rideId));
  for (let from = 0; from < path.length; from += 200) {
    await driver.ok('POST', '/driver/positions', {
      sentAt: Date.now(),
      points: path
        .slice(from, from + 200)
        .map((point, index) => ({ ...point, accuracy: 8, at: start + (from + index) * 500 })),
    });
  }
}

/** Un point tous les `gap` mètres le long d'une ligne. */
function every(line: Point[], gap: number): Point[] {
  const points = [line[0]!];
  let left = gap;
  for (const [index, end] of line.slice(1).entries()) {
    const start = line[index]!;
    const length = metersBetween(start, end);
    for (; left <= length; left += gap) {
      const part = left / length;
      points.push({
        latitude: start.latitude + (end.latitude - start.latitude) * part,
        longitude: start.longitude + (end.longitude - start.longitude) * part,
      });
    }
    left -= length;
  }
  return points;
}

describe('serveur neuf', () => {
  it('a des tarifs sans données de démonstration, et garde ceux déjà réglés', async () => {
    await world.db.delete(fares);
    await migrate(config().DATABASE_URL);
    expect((await (await world.client()).quote()).options).toHaveLength(2);

    await world.db.update(fares).set({ base: 333 }).where(eq(fares.kind, 'moto'));
    await world.db.delete(fares).where(eq(fares.kind, 'car'));
    await migrate(config().DATABASE_URL);
    const base = Object.fromEntries((await world.db.select().from(fares)).map((one) => [one.kind, one.base]));
    expect(base).toEqual({ moto: 333, car: DEFAULT_FARES.find((one) => one.kind === 'car')!.base });
  });
});

describe('devis', () => {
  it('calcule un vrai trajet et un prix pour chaque véhicule', async () => {
    const client = await world.client();
    const quote = await client.quote();
    expect(quote.options.map((one) => one.kind)).toEqual(['moto', 'car']);
    const [moto, car] = quote.options;
    expect(moto!.distanceMeters).toBeGreaterThan(2_000);
    expect(moto!.route.coordinates.length).toBeGreaterThan(10);
    expect(car!.fare.amount).toBeGreaterThan(moto!.fare.amount);
    expect(moto!.pickupSeconds).toBeNull();
    expect(quote.pickup.plusCode).toMatch(/\+/);
  });

  it('annonce le temps d’approche sans dire où est le chauffeur', async () => {
    const client = await world.client();
    const driver = await world.driver();
    const quote = await client.quote();
    expect(quote.options[0]!.pickupSeconds).toBeGreaterThan(0);
    expect(JSON.stringify(quote)).not.toContain(driver.id);
  });

  it('garde le nom choisi dans la recherche', async () => {
    const client = await world.client();
    const { status, body } = await client.call<Quote>('POST', '/quotes', {
      from: { ...MEDINE, name: 'Marché de Médine' },
      to: { ...BOLIBANA, name: 'Chez Oumou' },
    });
    expect(status).toBe(201);
    expect(body.pickup.label).toBe('Marché de Médine');
    expect(body.dropoff.label).toBe('Chez Oumou');
  });

  it('refuse hors de la zone, trop près, ou une position fausse', async () => {
    const client = await world.client();
    const send = (from: unknown, to: unknown) => client.call('POST', '/quotes', { from, to });
    const segou = { latitude: 13.4317, longitude: -6.2157 };
    expect((await send(segou, BOLIBANA)).body.code).toBe('PICKUP_OUTSIDE');
    expect((await send(BOLIBANA, segou)).body.code).toBe('DROPOFF_OUTSIDE');
    expect((await send(BOLIBANA, BOLIBANA)).body.code).toBe('TOO_CLOSE');
    expect((await send({ latitude: 120, longitude: 0 }, BOLIBANA)).body.code).toBe('INVALID_INPUT');
  });

  it('dit que les cartes sont en panne, au lieu d’inventer un prix', async () => {
    const client = await world.client();
    const service = world.app.get<unknown, { oam: OamClient }>(OamService);
    const working = service.oam;
    service.oam = new OamClient({ baseUrl: 'http://127.0.0.1:9/v1', maxRetries: 0 });
    try {
      const { status, body } = await client.call('POST', '/quotes', { from: MEDINE, to: BOLIBANA });
      expect(status).toBe(503);
      expect(body.code).toBe('MAPS_UNAVAILABLE');
    } finally {
      service.oam = working;
    }
  });
});

describe('une course complète', () => {
  it('va de la commande au paiement, avec la distance recalée sur les routes', async () => {
    const [client, driver, stranger, admin] = await Promise.all([
      world.client(),
      world.driver(),
      world.client(),
      world.admin(),
    ]);
    const live = await client.connect();
    const taken = next(live, 'ride', (ride) => ride.status === 'assigned');

    const ordered = await client.order('moto', 'Portail bleu');
    expect(ordered).toMatchObject({ status: 'searching', driver: null, asked: 1, note: 'Portail bleu' });

    const offer = await driver.offer();
    expect(offer).toMatchObject({ rideId: ordered.id, estimate: ordered.estimate });
    expect(offer.approachSeconds).toBeGreaterThan(0);
    // Avant d'accepter, le chauffeur ne connaît ni le nom ni le numéro du client.
    expect(JSON.stringify(offer)).not.toContain(client.session.user.phone);

    const accepted = await driver.ok<Ride>('POST', `/driver/offers/${offer.id}/accept`);
    expect(accepted.client).toMatchObject({ phone: client.session.user.phone });
    const seen = await taken;
    expect(seen.driver).toMatchObject({ phone: driver.session.user.phone, simulated: false });
    expect(seen.driverPosition).not.toBeNull();
    expect(seen.client).toBeNull();

    // Personne d'autre ne voit la course.
    expect((await stranger.call('GET', `/rides/${ordered.id}`)).status).toBe(404);
    expect((await stranger.call('POST', `/rides/${ordered.id}/cancel`, {})).status).toBe(404);

    const step = (name: string) => driver.call<Ride>('POST', `/driver/rides/${ordered.id}/${name}`);
    expect((await step('start')).body.code).toBe('RIDE_MOVED');
    expect((await step('arrive')).status).toBe(200);
    const started = await step('start');
    expect(started.body.status).toBe('in_progress');
    const left = await client.ok<{ seconds: number }>('GET', `/rides/${ordered.id}/eta`);
    expect(left.seconds).toBeGreaterThan(60);
    expect((await stranger.call('GET', `/rides/${ordered.id}/eta`)).status).toBe(404);
    expect((await client.call('POST', `/rides/${ordered.id}/cancel`, {})).status).toBe(409);

    await drive(driver, ordered.id, ordered.route.coordinates);
    const done = await driver.ok<Ride>('POST', `/driver/rides/${ordered.id}/complete`);
    expect(done.status).toBe('completed');
    expect(done.drivenMeters).toBeGreaterThan(ordered.distanceMeters * 0.85);
    expect(done.drivenMeters).toBeLessThan(ordered.distanceMeters * 1.15);
    expect(done.price! % 50).toBe(0);
    expect(done.price).toBeLessThanOrEqual(ordered.ceiling);

    // La course finie, le numéro et la position disparaissent.
    const receipt = await client.ok<Ride>('GET', `/rides/${ordered.id}`);
    expect(receipt.driver!.phone).toBeNull();
    expect(receipt.driverPosition).toBeNull();

    const rate = () => client.call<Ride>('POST', `/rides/${ordered.id}/rating`, { stars: 5 });
    expect((await rate()).body.rating).toEqual({ stars: 5, comment: null });
    expect((await rate()).body.code).toBe('CANNOT_RATE');

    const history = await client.ok<Page<RideSummary>>('GET', '/rides');
    expect(history.items).toMatchObject([{ id: ordered.id, amount: done.price, stars: 5 }]);
    const earnings = await driver.ok<Earnings>('GET', '/driver/earnings');
    expect(earnings.today).toMatchObject({ amount: done.price, rides: 1 });
    expect(earnings.week.days).toHaveLength(7);

    const file = await admin.ok<AdminRide>('GET', `/admin/rides/${ordered.id}`);
    expect(file.events.map((event) => event.status)).toEqual([
      'searching',
      'assigned',
      'arrived',
      'in_progress',
      'completed',
    ]);
    expect(file.matched!.coordinates.length).toBeGreaterThan(10);
    const stats = await admin.ok<Stats>('GET', '/admin/stats?days=7');
    expect(stats.totals).toMatchObject({ requested: 1, completed: 1, revenue: done.price });
    expect(stats.days).toHaveLength(7);
  });

  it('rend la même course quand la commande est envoyée deux fois', async () => {
    const client = await world.client();
    const quote = await client.quote();
    const send = () => client.ok<Ride>('POST', '/rides', { quoteId: quote.options[0]!.id });
    const first = await send();
    expect((await send()).id).toBe(first.id);
    const other = await client.call('POST', '/rides', { quoteId: quote.options[1]!.id });
    expect(other.body.code).toBe('RIDE_IN_PROGRESS');
  });

  it('refuse le devis de quelqu’un d’autre', async () => {
    const [client, thief] = await Promise.all([world.client(), world.client()]);
    const quote = await client.quote();
    expect((await thief.call('POST', '/rides', { quoteId: quote.options[0]!.id })).status).toBe(404);
  });

  it('n’accepte « je suis arrivé » que près du client', async () => {
    const client = await world.client();
    const driver = await world.driver('moto', { latitude: 12.675, longitude: -7.98 });
    const ride = await client.order();
    const offer = await driver.offer();
    await driver.ok('POST', `/driver/offers/${offer.id}/accept`);
    const arrived = await driver.call('POST', `/driver/rides/${ride.id}/arrive`);
    expect(arrived.body.code).toBe('TOO_FAR');
  });
});

describe('attribution', () => {
  it('donne la course à un seul chauffeur, même s’ils acceptent ensemble', async () => {
    const team = await Promise.all([world.driver(), world.driver(), world.driver()]);
    for (let round = 0; round < 6; round += 1) {
      const client = await world.client();
      const ride = await client.order();
      const asked = await Promise.all(team.map((driver) => driver.offer()));
      const answers = await Promise.all(
        team.map((driver, index) =>
          driver.call<Ride>('POST', `/driver/offers/${asked[index]!.id}/accept`),
        ),
      );
      const won = answers.filter((one) => one.status === 200);
      expect(won).toHaveLength(1);
      expect(answers.filter((one) => one.body.code === 'RIDE_TAKEN')).toHaveLength(2);

      const [row] = await world.db.select().from(rides).where(eq(rides.id, ride.id));
      expect(row!.driverId).toBe(won[0]!.body.driver!.id);
      const states = await world.db
        .select({ status: offers.status })
        .from(offers)
        .where(eq(offers.rideId, ride.id));
      expect(states.map((one) => one.status).sort()).toEqual(['accepted', 'withdrawn', 'withdrawn']);
      await client.ok('POST', `/rides/${ride.id}/cancel`, { reason: 'Test' });
    }
  });

  it('laisse la base refuser deux courses au même chauffeur', async () => {
    const [driver, one, two] = await Promise.all([world.driver(), world.client(), world.client()]);
    const [first, second] = await Promise.all([one.order(), two.order()]);
    await world.db
      .update(rides)
      .set({ status: 'assigned', driverId: driver.id })
      .where(eq(rides.id, first.id));
    await expect(
      world.db
        .update(rides)
        .set({ status: 'assigned', driverId: driver.id })
        .where(eq(rides.id, second.id)),
    ).rejects.toMatchObject({ cause: { constraint: 'one_ride_per_driver' } });
  });

  it('passe au suivant après un refus, puis renonce', async () => {
    const [client, driver] = await Promise.all([world.client(), world.driver()]);
    const ride = await client.order();
    const offer = await driver.offer();
    expect((await driver.call('POST', `/driver/offers/${offer.id}/decline`)).status).toBe(204);
    const late = await world.driver();
    const second = await late.offer();
    expect(second.rideId).toBe(ride.id);
    // Personne ne répond : la demande expire, puis la recherche s'arrête.
    const end = await waitFor(async () => {
      const seen = await client.ok<Ride>('GET', `/rides/${ride.id}`);
      return seen.status === 'unserved' && seen;
    }, 15_000);
    expect(end.asked).toBe(2);
    expect((await late.call('POST', `/driver/offers/${second.id}/accept`)).status).toBe(409);
  });

  it('n’appelle ni un chauffeur hors ligne, ni une voiture pour une moto', async () => {
    const [client, off, car] = await Promise.all([world.client(), world.driver(), world.driver('car')]);
    await off.ok('PUT', '/driver/online', { online: false });
    expect((await client.order('moto')).asked).toBe(0);
    expect(await car.ok('GET', '/driver/offer')).toEqual({ offer: null });
  });

  it('cherche quelqu’un d’autre quand le chauffeur renonce', async () => {
    const [client, driver] = await Promise.all([world.client(), world.driver()]);
    const ride = await client.order();
    await driver.ok('POST', `/driver/offers/${(await driver.offer()).id}/accept`);
    const other = await world.driver();
    await driver.ok('POST', `/driver/rides/${ride.id}/release`, { reason: 'Pneu crevé' });
    expect(await driver.ok('GET', '/rides/active')).toEqual({ ride: null });
    expect((await other.offer()).rideId).toBe(ride.id);
  });
});

describe('administration', () => {
  it('valide un dossier, le suspend, et note chaque geste', async () => {
    const [admin, driver] = await Promise.all([world.admin(), world.driver('moto', null)]);
    const go = () => driver.call('PUT', '/driver/online', { online: true, position: MEDINE });
    expect((await go()).body.code).toBe('NOT_APPROVED');
    const review = (body: unknown) => admin.call('PUT', `/admin/drivers/${driver.id}/review`, body);
    expect((await review({ review: 'rejected' })).body).toMatchObject({ code: 'INVALID_INPUT' });
    expect((await review({ review: 'approved' })).status).toBe(200);
    expect((await go()).status).toBe(200);
    expect((await review({ review: 'suspended', note: 'Plainte' })).status).toBe(200);
    expect(await driver.ok('GET', '/driver')).toMatchObject({ review: 'suspended', online: false });
    const journal = await admin.ok<Page<AuditEntry>>('GET', '/admin/audit');
    expect(journal.items.map((entry) => entry.action)).toEqual(['driver.suspended', 'driver.approved']);
  });

  it('change le tarif des prochaines courses, pas de celles déjà commandées', async () => {
    const [admin, client] = await Promise.all([world.admin(), world.client()]);
    const ride = await client.order();
    await admin.ok('PUT', '/admin/fares', {
      kind: 'moto',
      base: 5_000,
      perKm: 100,
      perMinute: 10,
      minimum: 500,
      nightPercent: 0,
    });
    const other = await world.client();
    expect((await other.quote()).options[0]!.fare.amount).toBeGreaterThan(5_000);
    expect((await client.ok<Ride>('GET', `/rides/${ride.id}`)).estimate).toBe(ride.estimate);
    const bad = await admin.call('PUT', '/admin/fares', { kind: 'moto', base: -1 });
    expect(bad.body.code).toBe('INVALID_INPUT');
  });

  it('essaie un tarif sans l’enregistrer', async () => {
    const [admin, client] = await Promise.all([world.admin(), world.client()]);
    const fare = { kind: 'moto', base: 300, perKm: 100, perMinute: 10, minimum: 500, nightPercent: 50 };
    const trip = { distanceMeters: 6_000, durationSeconds: 900, night: true };
    const { amount, night } = await admin.ok<Fare>('POST', '/admin/fares/preview', { fare, ...trip });
    // (300 + 600 + 150) × 1,5 = 1 575, arrondi à 1 600.
    expect({ amount, night }).toEqual({ amount: 1_600, night: true });
    const saved = await admin.ok<FareRule[]>('GET', '/admin/fares');
    expect(saved.find(({ kind }) => kind === 'moto')!.base).toBe(250);
    expect((await client.call('POST', '/admin/fares/preview', { fare, ...trip })).status).toBe(403);
  });

  it('cherche une course sans prendre « % » pour un joker', async () => {
    const [admin, client] = await Promise.all([world.admin(), world.client('Oumou Test')]);
    await client.order();
    const find = (q: string) =>
      admin.ok<{ total: number }>('GET', `/admin/rides?q=${encodeURIComponent(q)}`);
    expect((await find('oumou')).total).toBe(1);
    expect((await find('%')).total).toBe(0);
    const users = await admin.ok<{ items: { name: string; rides: number }[] }>('GET', '/admin/users');
    expect(users.items.find((one) => one.name === 'Oumou Test')!.rides).toBe(1);
  });
});

it('compte une journée à l’heure de Bamako', async () => {
  const { rows } = await world.db.execute(
    sql`select ('2026-12-26T23:59:00Z'::timestamptz at time zone 'Africa/Bamako')::date::text as day`,
  );
  expect(rows[0]).toEqual({ day: '2026-12-26' });
});
