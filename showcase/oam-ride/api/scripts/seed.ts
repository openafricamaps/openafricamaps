/**
 * Données de démonstration : `pnpm db:seed`.
 *
 * Tout ce qui est créé ici porte `demo = true`, et l'interface le dit. Relancer
 * le script efface ces données et les recrée ; le reste n'est pas touché.
 * Les trajets sont calculés par OpenAfricaMaps ; les personnes, les prix payés
 * et les notes sont inventés.
 */
import { OamClient, type TransportMode } from '@openafricamaps/sdk';
import { eq, inArray, sql } from 'drizzle-orm';
import type { FareRule, Line, Place, VehicleKind } from '@contract';
import { hashPassword } from '../src/auth/auth.service.js';
import { config } from '../src/config.js';
import { openDatabase, type Transaction } from '../src/db/client.js';
import { migrate } from '../src/db/migrate.js';
import {
  auditLog,
  drivers,
  rideEvents,
  rides,
  users,
  vehicles,
} from '../src/db/schema.js';
import { DEFAULT_FARES } from '../src/domain/default-fares.js';
import { finalPrice, priceOf } from '../src/domain/fare.js';
import { hourIn } from '../src/domain/local-time.js';
import { newCode } from '../src/rides/rides.service.js';
import {
  ADMIN,
  CLIENT,
  CLIENTS,
  DRIVER,
  PENDING,
  PLACES,
  SIMULATED,
  type DemoDriver,
} from './demo-people.js';

const DAYS = 28;
/** Courses par jour, du lundi au dimanche. */
const PER_DAY = [9, 8, 9, 10, 12, 13, 7];
/** Poids de chaque heure : le matin, midi, la descente, un peu de nuit. */
const HOURS = [1, 0, 0, 0, 0, 1, 3, 8, 9, 5, 4, 5, 7, 6, 4, 5, 8, 10, 9, 6, 4, 3, 2, 1];

/** Hasard reproductible : le même jeu de données à chaque fois. */
let state = 20261226;
function random(): number {
  state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
  return state / 4_294_967_296;
}
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
const between = (min: number, max: number) => min + random() * (max - min);

function weightedHour(): number {
  let left = random() * HOURS.reduce((a, b) => a + b, 0);
  return HOURS.findIndex((weight) => (left -= weight) < 0);
}

interface Trip {
  from: Place & { area: string | null };
  to: Place;
  distanceMeters: number;
  durationSeconds: number;
  route: Line;
}

async function findTrips(): Promise<Record<VehicleKind, Trip[]>> {
  const oam = new OamClient({ baseUrl: config().OAM_URL, apiKey: config().OAM_API_KEY });
  const near = [12.6392, -8.0028] as const;
  const places = (
    await Promise.all(
      PLACES.map(async (name) => {
        const { data } = await oam.autocomplete({ q: name, country: 'ml', at: near, limit: 20, lang: 'fr' });
        // La recherche couvre tout le pays : on garde le premier résultat de Bamako.
        const found = data.find(
          ({ location }) =>
            location && Math.hypot(location.latitude - near[0], location.longitude - near[1]) < 0.25,
        );
        if (!found?.location) {
          console.warn(`  introuvable : ${name}`);
          return null;
        }
        const { data: around } = await oam.reverse(found.location, { lang: 'fr' });
        return {
          ...found.location,
          label: found.name,
          landmark: around.locality?.name === found.name ? null : (around.locality?.name ?? null),
          plusCode: around.plusCode.local,
          area: around.locality?.name ?? null,
        };
      }),
    )
  ).filter((place) => place !== null);

  const pairs = Array.from({ length: 26 }, (_, index) => {
    const from = places[index % places.length]!;
    let to = pick(places);
    while (to === from) to = pick(places);
    return { from, to };
  });
  const along = async (mode: TransportMode): Promise<Trip[]> => {
    const found = await Promise.all(
      pairs.map(async ({ from, to }) => {
        const { data } = await oam.directions({ from, to, mode });
        const [route] = data.routes;
        if (!route) return null;
        const { area: _, ...place } = to;
        return {
          from,
          to: place,
          distanceMeters: Math.round(route.distanceMeters),
          durationSeconds: Math.round(route.durationSeconds),
          route: route.geometry,
        };
      }),
    );
    return found.filter((trip) => trip !== null);
  };
  return { moto: await along('motorcycle'), car: await along('driving') };
}

async function addDriver(
  tx: Transaction,
  person: DemoDriver,
  passwordHash: string,
  values: Partial<typeof drivers.$inferInsert>,
): Promise<string> {
  const [user] = await tx
    .insert(users)
    .values({ role: 'driver', name: person.name, phone: person.phone, passwordHash, demo: true })
    .returning({ id: users.id });
  await tx.insert(drivers).values({ userId: user!.id, licence: person.licence, ...values });
  await tx.insert(vehicles).values({ driverId: user!.id, ...person.vehicle });
  return user!.id;
}

if (process.env.NODE_ENV === 'production') {
  throw new Error('Ces données sont fictives : ce script ne tourne pas en production.');
}

// Lue après la configuration, qui charge `.env`.
const { DATABASE_URL, SERVICE_TIME_ZONE: zone } = config();
const password = process.env.SEED_PASSWORD;
if (!password) throw new Error('SEED_PASSWORD manque : voir api/.env.example.');

await migrate(DATABASE_URL);
const { db, pool } = openDatabase(DATABASE_URL);
console.log('Trajets demandés à OpenAfricaMaps…');
const trips = await findTrips();
const passwordHash = await hashPassword(password);

const total = await db.transaction(async (tx) => {
  const old = tx.select({ id: users.id }).from(users).where(eq(users.demo, true));
  await tx.delete(rides).where(inArray(rides.clientId, old));
  await tx.delete(rides).where(inArray(rides.driverId, old));
  await tx.delete(users).where(eq(users.demo, true));

  const [admin] = await tx
    .insert(users)
    .values({ role: 'admin', ...ADMIN, passwordHash, demo: true })
    .returning({ id: users.id });
  const clients = await tx
    .insert(users)
    .values([CLIENT, ...CLIENTS].map((person) => ({ role: 'client' as const, ...person, passwordHash, demo: true })))
    .returning({ id: users.id });

  const fleet: Record<VehicleKind, string[]> = { moto: [], car: [] };
  fleet.moto.push(await addDriver(tx, DRIVER, passwordHash, { review: 'approved' }));
  for (const person of SIMULATED) {
    const id = await addDriver(tx, person, passwordHash, { review: 'approved', simulated: true });
    fleet[person.vehicle.kind].push(id);
  }
  for (const person of PENDING) await addDriver(tx, person, passwordHash, { review: 'pending' });
  await tx.insert(auditLog).values({
    actorId: admin!.id,
    action: 'seed',
    target: 'Données de démonstration',
    detail: { days: DAYS },
  });

  let count = 0;
  const today = new Date();
  for (let ago = DAYS; ago >= 1; ago -= 1) {
    const day = new Date(today.getTime() - ago * 86_400_000);
    const rate = PER_DAY[(day.getUTCDay() + 6) % 7]!;
    for (let i = Math.round(rate * between(0.7, 1.3)); i > 0; i -= 1) {
      const kind: VehicleKind = random() < 0.68 ? 'moto' : 'car';
      const trip = pick(trips[kind]);
      const rule: FareRule = DEFAULT_FARES.find((one) => one.kind === kind)!;
      const requestedAt = new Date(day);
      requestedAt.setUTCHours(weightedHour(), Math.floor(random() * 60), Math.floor(random() * 60));
      const hour = hourIn(zone, requestedAt);
      const quoted = priceOf(rule, { ...trip, hour });
      const { area, ...pickup } = trip.from;
      const fate = random();
      const base = {
        code: newCode(),
        clientId: pick(clients).id,
        kind,
        pickup,
        pickupAt: pickup,
        dropoff: trip.to,
        dropoffAt: trip.to,
        pickupArea: area,
        distanceMeters: trip.distanceMeters,
        durationSeconds: trip.durationSeconds,
        route: trip.route,
        rule,
        fare: quoted,
        demo: true,
        requestedAt,
      };
      const later = (seconds: number) => new Date(requestedAt.getTime() + seconds * 1000);
      let values: typeof rides.$inferInsert;
      if (fate < 0.06) {
        values = { ...base, status: 'unserved', endedAt: later(90) };
      } else if (fate < 0.15) {
        values = {
          ...base,
          status: 'cancelled',
          endedAt: later(between(20, 240)),
          cancelledBy: 'client',
          cancelReason: pick(['Trop long à venir', 'J’ai trouvé autrement', 'Mauvaise adresse']),
        };
      } else {
        const wait = between(120, 560);
        const drivenMeters = Math.round(trip.distanceMeters * between(0.97, 1.09));
        const fare = finalPrice(rule, quoted, { ...trip, drivenMeters, hour });
        const started = wait + between(20, 120);
        values = {
          ...base,
          status: 'completed',
          driverId: pick(fleet[kind]),
          assignedAt: later(between(5, 40)),
          arrivedAt: later(wait),
          startedAt: later(started),
          endedAt: later(started + trip.durationSeconds * between(0.95, 1.5)),
          pickupSeconds: Math.round(wait),
          drivenMeters,
          price: fare.amount,
          finalFare: fare,
          stars: random() < 0.7 ? pick([5, 5, 5, 4, 4, 5, 3, 4, 2]) : null,
        };
      }
      const [ride] = await tx.insert(rides).values(values).returning({ id: rides.id });
      const steps = [
        { status: 'searching' as const, at: requestedAt },
        { status: 'assigned' as const, at: values.assignedAt },
        { status: 'arrived' as const, at: values.arrivedAt },
        { status: 'in_progress' as const, at: values.startedAt },
        { status: values.status!, at: values.endedAt },
      ].filter((step): step is { status: typeof step.status; at: Date } => step.at != null);
      await tx.insert(rideEvents).values(steps.map((step) => ({ rideId: ride!.id, ...step })));
      count += 1;
    }
  }
  return count;
});
await db.execute(sql`analyze`);
await pool.end();

console.log(`
${total} courses sur ${DAYS} jours, ${SIMULATED.length} chauffeurs simulés.
Mot de passe de tous ces comptes : la valeur de SEED_PASSWORD.

  Administration   ${ADMIN.phone}   ${ADMIN.name}
  Client           ${CLIENT.phone}   ${CLIENT.name}
  Chauffeur        ${DRIVER.phone}   ${DRIVER.name}
`);
