import { OsrmRoutingProvider } from './osrm.provider';
import type { ModeFallback, TransportMode } from './routing.types';

const CAR = 'http://car:5000';
const TRUCK = 'http://truck:5000';
const A = { latitude: 12.6392, longitude: -8.0028 };
const B = { latitude: 12.5906, longitude: -7.9592 };

const trip = {
  distance: 1000,
  duration: 120,
  geometry: {
    coordinates: [
      [-8.0028, 12.6392],
      [-7.9592, 12.5906],
    ],
  },
  legs: [],
};

/** One valid OSRM answer that every service can read. */
const OSRM_ANSWER = {
  code: 'Ok',
  routes: [trip],
  trips: [trip],
  matchings: [trip],
  tracepoints: [],
  waypoints: [],
  durations: [[120]],
  distances: [[1000]],
};

type Operation = (
  provider: OsrmRoutingProvider,
  mode: TransportMode,
) => Promise<{ modeFallback?: ModeFallback }>;

const OPERATIONS: Array<[string, Operation]> = [
  ['route', (p, mode) => p.route({ waypoints: [A, B], mode })],
  ['matrix', (p, mode) => p.matrix({ origins: [A], destinations: [B], mode })],
  ['match', (p, mode) => p.match({ path: [A, B], mode })],
  [
    'isochrone',
    (p, mode) => p.isochrone({ center: A, contourMinutes: [5], mode }),
  ],
  ['optimize', (p, mode) => p.optimize({ waypoints: [A, B], mode })],
  ['nearest', (p, mode) => p.nearest({ point: A, mode })],
];

describe('modeFallback — la voiture a remplacé le mode demandé', () => {
  const originalEnv = { ...process.env };
  const down = new Set<string>();
  let provider: OsrmRoutingProvider;

  beforeEach(() => {
    down.clear();
    process.env.OSRM_BASE_URL = CAR;
    for (const mode of ['MOTO', 'TRICYCLE', 'TRUCK', 'FOOT', 'BIKE']) {
      delete process.env[`OSRM_${mode}_URL`];
    }
    global.fetch = jest.fn((url: string) =>
      down.has(new URL(url).origin)
        ? Promise.reject(new Error('ECONNREFUSED'))
        : Promise.resolve(new Response(JSON.stringify(OSRM_ANSWER))),
    );
    provider = new OsrmRoutingProvider();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe.each(OPERATIONS)('%s', (_name, run) => {
    it('prévient quand le moteur camion n’est pas installé', async () => {
      const result = await run(provider, 'truck');
      expect(result.modeFallback).toMatchObject({
        requested: 'truck',
        used: 'driving',
      });
      expect(result.modeFallback?.message).toContain('computed for a car');
    });

    it('prévient quand le moteur camion est installé mais en panne', async () => {
      process.env.OSRM_TRUCK_URL = TRUCK;
      down.add(TRUCK);
      const result = await run(provider, 'truck');
      expect(result.modeFallback?.requested).toBe('truck');
    });

    it('ne dit rien quand le moteur camion a répondu', async () => {
      process.env.OSRM_TRUCK_URL = TRUCK;
      const result = await run(provider, 'truck');
      expect(result.modeFallback).toBeUndefined();
    });

    it('ne dit rien pour la voiture', async () => {
      const result = await run(provider, 'driving');
      expect(result.modeFallback).toBeUndefined();
    });
  });

  it.each<TransportMode>(['motorcycle', 'tricycle'])(
    'prévient aussi pour %s',
    async (mode) => {
      const result = await provider.route({ waypoints: [A, B], mode });
      expect(result.modeFallback?.requested).toBe(mode);
    },
  );

  it('ne prend pas un moteur piéton pour la voiture quand l’URL est partagée par profil', async () => {
    process.env.OSRM_BASE_URL = 'http://osrm/{profile}';
    process.env.OSRM_FOOT_URL = 'http://osrm/{profile}';
    const result = await provider.route({ waypoints: [A, B], mode: 'walking' });
    expect(result.modeFallback).toBeUndefined();
  });
});
