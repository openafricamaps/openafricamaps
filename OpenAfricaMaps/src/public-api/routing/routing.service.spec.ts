import type { PrismaService } from '../../prisma/prisma.service';
import type { RedisService } from '../../redis/redis.service';
import type { OsrmRoutingProvider } from './osrm.provider';
import { optimizeCacheKey } from './route-cache-keys';
import { RoutingService } from './routing.service';
import type { RouteRequest } from './routing.types';

/** 08:00 in Douala (peak hour), but 07:00 in UTC (not yet). */
const MONDAY_0700_UTC = new Date('2026-12-21T07:00:00Z');
const DOUALA = { latitude: 4.05, longitude: 9.7 };

describe('RoutingService — heures de pointe à l’heure locale', () => {
  const originalEnv = { ...process.env };
  const queryRaw = jest.fn();
  const route = jest.fn().mockResolvedValue({ engine: 'osrm', routes: [] });
  const keys: string[] = [];
  let service: RoutingService;

  const request: RouteRequest = {
    waypoints: [DOUALA, { latitude: 4.06, longitude: 9.72 }],
    mode: 'driving',
    departureTime: MONDAY_0700_UTC,
  };
  const routedWith = () => (route.mock.calls as Array<[RouteRequest]>)[0][0];

  beforeEach(() => {
    jest.clearAllMocks();
    keys.length = 0;
    service = new RoutingService(
      {
        remember: (key: string, _ttl: number, load: () => unknown) => {
          keys.push(key);
          return load();
        },
      } as unknown as RedisService,
      { route } as unknown as OsrmRoutingProvider,
      { $queryRaw: queryRaw } as unknown as PrismaService,
    );
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('lit l’heure du pays de départ, dans la requête et la clé de cache', async () => {
    process.env.OAM_TRAFFIC_PROFILE = 'urban';
    queryRaw.mockResolvedValue([{ timezone: 'Africa/Douala' }]);

    await service.route(request);

    // 07:00 UTC = 08:00 à Douala : heure de pointe. En UTC, elle ne le serait pas.
    expect(routedWith().timezone).toBe('Africa/Douala');
    expect(keys[0]).toContain(':cong=1.35');
  });

  it('n’interroge pas la base quand le profil de trafic est désactivé', async () => {
    delete process.env.OAM_TRAFFIC_PROFILE;
    await service.route(request);
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('calcule quand même l’itinéraire si la base est indisponible', async () => {
    process.env.OAM_TRAFFIC_PROFILE = 'urban';
    queryRaw.mockRejectedValue(new Error('down'));

    await service.route(request);

    expect(routedWith().timezone).toBeUndefined();
    expect(keys[0]).not.toContain(':cong=');
  });
});

describe('optimizeCacheKey', () => {
  it('sépare les tournées dont l’ordre imposé diffère', () => {
    const request = {
      mode: 'motorcycle' as const,
      waypoints: [
        { latitude: 12.6, longitude: -8 },
        { latitude: 12.7, longitude: -8 },
        { latitude: 12.8, longitude: -8 },
      ],
    };
    const keys = [undefined, [[1, 2]], [[2, 1]]].map((before) =>
      optimizeCacheKey({
        ...request,
        before: before as Array<[number, number]> | undefined,
      }),
    );
    expect(new Set(keys).size).toBe(3);
    // Une liste vide n'impose rien.
    expect(optimizeCacheKey({ ...request, before: [] })).toBe(keys[0]);
  });
});
