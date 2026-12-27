/**
 * Chauffeurs simulés : `pnpm simulate`.
 *
 * Chaque chauffeur se connecte comme un vrai téléphone, roule sur des
 * itinéraires d'OpenAfricaMaps, accepte les courses et les mène au bout. Les
 * comptes viennent de `pnpm db:seed` et portent `simulated` : l'application et
 * la console l'écrivent.
 *
 *   pnpm simulate                     8 chauffeurs, 4 fois plus vite qu'en vrai
 *   pnpm simulate --speed 1           à vitesse réelle
 *   pnpm simulate --drivers 3
 *   pnpm simulate --clients 2         des clients commandent aussi
 */
import { OamClient, type TransportMode } from '@openafricamaps/sdk';
import { io, type Socket } from 'socket.io-client';
import { parseArgs } from 'node:util';
import type { ClientEvents, Offer, Point, Quote, Ride, ServerEvents, Session } from '@contract';
import { config } from '../src/config.js';
import { metersBetween } from '../src/domain/track.js';
import { CLIENTS, SIMULATED } from './demo-people.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Ces données sont fictives : ce script ne tourne pas en production.');
}

const { values: flags } = parseArgs({
  // `pnpm simulate -- --speed 2` transmet aussi le double tiret.
  args: process.argv.slice(2).filter((one) => one !== '--'),
  options: {
    drivers: { type: 'string', default: '8' },
    clients: { type: 'string', default: '0' },
    speed: { type: 'string', default: '4' },
    api: { type: 'string', default: `http://localhost:${config().PORT}` },
  },
});
const SPEED = Math.max(0.5, Number(flags.speed));
/** Une position par seconde. */
const TICK = 1_000;
const CENTER: Point = { latitude: 12.6392, longitude: -8.0028 };
const oam = new OamClient({ baseUrl: config().OAM_URL, apiKey: config().OAM_API_KEY });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const random = (min: number, max: number) => min + Math.random() * (max - min);
const around = (center: Point, km: number): Point => ({
  latitude: center.latitude + random(-km, km) / 111,
  longitude: center.longitude + random(-km, km) / 108,
});

/** Un compte connecté, qui renouvelle ses jetons comme l'application. */
class Device {
  private session!: Session;
  socket!: Socket<ServerEvents, ClientEvents>;

  constructor(readonly name: string) {}

  async signIn(phone: string): Promise<void> {
    const password = process.env.SEED_PASSWORD;
    this.session = await this.send('POST', '/auth/login', { phone, password }, false);
    this.socket = io(flags.api, {
      transports: ['websocket'],
      auth: (done) => void this.fresh().then((token) => done({ token })),
    });
    // Le serveur coupe quand le jeton expire : on revient avec un neuf.
    this.socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') this.socket.connect();
    });
  }

  private async fresh(): Promise<string> {
    if (this.session.accessExpiresAt - Date.now() < 60_000) {
      this.session = await this.send(
        'POST',
        '/auth/refresh',
        { refreshToken: this.session.refreshToken },
        false,
      );
    }
    return this.session.accessToken;
  }

  async send<T>(method: string, path: string, body?: unknown, signed = true): Promise<T> {
    const response = await fetch(`${flags.api}${path}`, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(signed ? { authorization: `Bearer ${await this.fresh()}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    const data = (text ? JSON.parse(text) : null) as T & { message?: string };
    if (!response.ok) throw new Error(`${path} : ${data?.message ?? response.status}`);
    return data;
  }
}

/** Posé sur une route, et non sur un toit ou dans le fleuve. */
async function onRoad(point: Point, mode: TransportMode): Promise<Point> {
  const { data } = await oam.nearest(point, { mode });
  return data.points[0]?.location ?? point;
}

class SimulatedDriver {
  private readonly device: Device;
  private position: Point = around(CENTER, 3);
  private heading = 0;
  /** Change à chaque nouvelle tâche : la conduite précédente s'arrête. */
  private task = 0;

  constructor(private readonly person: (typeof SIMULATED)[number]) {
    this.device = new Device(person.name);
  }

  private get mode(): TransportMode {
    return this.person.vehicle.kind === 'moto' ? 'motorcycle' : 'driving';
  }

  async start(): Promise<void> {
    await this.device.signIn(this.person.phone);
    this.position = await onRoad(this.position, this.mode);
    this.device.socket.on('offer', (offer) => void this.consider(offer));
    this.device.socket.on('ride', (ride) => {
      if (ride.status === 'cancelled') {
        this.say(`${ride.code} annulée`);
        void this.roam();
      }
    });
    setInterval(() => this.report(), TICK);
    const { ride } = await this.device.send<{ ride: Ride | null }>('GET', '/rides/active');
    await this.device.send('PUT', '/driver/online', { online: true, position: this.position });
    if (ride) void this.serve(ride);
    else void this.roam();
  }

  private say(text: string): void {
    console.log(`${new Date().toLocaleTimeString('fr-FR')}  ${this.person.name.padEnd(20)} ${text}`);
  }

  private report(): void {
    const at = Date.now();
    this.device.socket.volatile.emit(
      'positions',
      { sentAt: at, points: [{ ...this.position, heading: this.heading, speed: null, accuracy: 8, at }] },
      () => undefined,
    );
  }

  /** Entre deux courses, il tourne dans la ville et s'arrête souvent. */
  private async roam(): Promise<void> {
    const task = ++this.task;
    while (task === this.task) {
      await this.drive(around(CENTER, 5), task, 0.7);
      await sleep(random(10_000, 40_000) / SPEED);
    }
  }

  private async consider(offer: Offer): Promise<void> {
    await sleep(random(1_500, 5_000));
    try {
      const ride = await this.device.send<Ride>('POST', `/driver/offers/${offer.id}/accept`);
      this.say(`prend ${ride.code} : ${ride.pickup.label} → ${ride.dropoff.label}`);
      void this.serve(ride);
    } catch {
      // Un autre a été plus rapide.
    }
  }

  private async serve(ride: Ride): Promise<void> {
    const task = ++this.task;
    const step = (name: string) => this.device.send<Ride>('POST', `/driver/rides/${ride.id}/${name}`);
    try {
      let { status } = ride;
      if (status === 'assigned') {
        await this.drive(ride.pickup, task);
        if (task !== this.task) return;
        this.report();
        await sleep(400);
        ({ status } = await step('arrive'));
        this.say(`attend le client de ${ride.code}`);
        await sleep(6_000);
      }
      if (status === 'arrived') {
        if (task !== this.task) return;
        ({ status } = await step('start'));
      }
      await this.drive(ride.dropoff, task);
      if (task !== this.task) return;
      this.report();
      await sleep(400);
      const done = await step('complete');
      this.say(`termine ${ride.code} : ${done.price} F pour ${done.drivenMeters ?? '?'} m`);
    } catch (error) {
      this.say(error instanceof Error ? error.message : String(error));
    }
    if (task === this.task) void this.roam();
  }

  /** Suit un itinéraire réel, d'une position par seconde. */
  private async drive(to: Point, task: number, pace = 1): Promise<void> {
    let route;
    try {
      const { data } = await oam.directions({ from: this.position, to, mode: this.mode });
      [route] = data.routes;
    } catch {
      return sleep(5_000).then(() => undefined);
    }
    if (!route || route.geometry.coordinates.length < 2) return;
    const points = route.geometry.coordinates.map(([longitude, latitude]) => ({ latitude, longitude }));
    const perTick = (route.distanceMeters / route.durationSeconds) * SPEED * pace * (TICK / 1000);
    let index = 0;
    while (index < points.length - 1 && task === this.task) {
      // Au-delà de 60 m/s, le serveur prend le mouvement pour un saut du GPS.
      let left = Math.min(55, perTick * random(0.8, 1.2));
      while (index < points.length - 1) {
        const target = points[index + 1]!;
        const gap = metersBetween(this.position, target);
        if (gap > 0.5) this.heading = bearing(this.position, target);
        if (gap > left) {
          this.position = {
            latitude: this.position.latitude + ((target.latitude - this.position.latitude) * left) / gap,
            longitude: this.position.longitude + ((target.longitude - this.position.longitude) * left) / gap,
          };
          break;
        }
        this.position = target;
        left -= gap;
        index += 1;
      }
      await sleep(TICK);
    }
  }
}

/** Un client qui commande, attend, note, puis recommence plus tard. */
async function client(person: (typeof CLIENTS)[number]): Promise<void> {
  const device = new Device(person.name);
  await device.signIn(person.phone);
  for (;;) {
    await sleep(random(8_000, 40_000));
    try {
      const { ride: running } = await device.send<{ ride: Ride | null }>('GET', '/rides/active');
      if (running) continue;
      const quote = await device.send<Quote>('POST', '/quotes', {
        from: await onRoad(around(CENTER, 4), 'driving'),
        to: around(CENTER, 5),
      });
      const option = quote.options[Math.random() < 0.7 ? 0 : 1]!;
      const ride = await device.send<Ride>('POST', '/rides', { quoteId: option.id });
      const end = await new Promise<Ride>((resolve) => {
        const listen = (next: Ride) => {
          if (next.id !== ride.id || !next.endedAt) return;
          device.socket.off('ride', listen);
          resolve(next);
        };
        device.socket.on('ride', listen);
      });
      if (end.status === 'completed') {
        await device.send('POST', `/rides/${ride.id}/rating`, { stars: Math.random() < 0.7 ? 5 : 4 });
      }
    } catch (error) {
      console.log(`${person.name} : ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

function bearing(from: Point, to: Point): number {
  const rad = Math.PI / 180;
  const y = Math.sin((to.longitude - from.longitude) * rad) * Math.cos(to.latitude * rad);
  const x =
    Math.cos(from.latitude * rad) * Math.sin(to.latitude * rad) -
    Math.sin(from.latitude * rad) * Math.cos(to.latitude * rad) * Math.cos((to.longitude - from.longitude) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

console.log(`Simulation, vitesse × ${SPEED}. Ctrl + C pour arrêter.`);
await Promise.all([
  ...SIMULATED.slice(0, Number(flags.drivers)).map((person) => new SimulatedDriver(person).start()),
  ...CLIENTS.slice(0, Number(flags.clients)).map((person) => {
    void client(person);
    return Promise.resolve();
  }),
]);
