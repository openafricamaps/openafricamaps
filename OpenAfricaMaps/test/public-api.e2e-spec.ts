import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { configureHttp } from '../src/bootstrap/http-config';
import { ApiKeysService } from '../src/console/api-keys.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { encodePlusCode } from '../src/public-api/geocoding/plus-code';
import { BasemapReader } from '../src/public-api/maps/basemap.reader';
import { OsrmRoutingProvider } from '../src/public-api/routing/osrm.provider';
import { RedisConnection } from '../src/redis/redis-connection';

interface Envelope<T> {
  data: T;
}

// Must disable worker loops before importing AppModule
process.env.GEO_WORKER_ENABLED = 'false';

import { AppModule } from '../src/app.module';

describe('OpenAfricaMaps Public API (E2E)', () => {
  let app: INestApplication;
  let dataTmpDir: string;
  const savedEnv = { ...process.env };
  /** Rows of the `api_keys` table: keys created with the admin API. */
  let apiKeyRows: Array<Record<string, unknown>> = [];

  function setApiKeys(
    rows: Array<{ secret: string } & Record<string, unknown>>,
  ) {
    apiKeyRows = rows.map(({ secret, ...row }) => ({
      id: `id_${secret}`,
      name: secret,
      kind: 'SECRET',
      keyHash: createHash('sha256').update(secret).digest('hex'),
      scopes: [],
      allowedOrigins: [],
      rpm: 600,
      dailyQuota: null,
      expiresAt: null,
      revokedAt: null,
      usageDaily: [],
      ...row,
    }));
    app.get(ApiKeysService).invalidateCache();
  }

  beforeAll(async () => {
    dataTmpDir = mkdtempSync(join(tmpdir(), 'oam-e2e-'));
    const offlineDir = join(dataTmpDir, 'offline');
    mkdirSync(offlineDir, { recursive: true });
    writeFileSync(
      join(offlineDir, 'bamako.pmtiles'),
      Buffer.from('PMTiles-Sample-Archive-Data-123456'),
    );
    writeFileSync(
      join(offlineDir, 'bamako.meta.json'),
      JSON.stringify({
        id: 'bamako',
        name: 'Bamako Metro',
        countryCode: 'ML',
        bbox: [-8.1, 12.5, -7.9, 12.7],
        maxzoom: 14,
        sizeBytes: 34,
        sha256: 'abc123def456',
        createdAt: '2026-11-19T00:00:00.000Z',
        fileName: 'bamako.pmtiles',
      }),
    );

    process.env.OAM_DATA_DIR = dataTmpDir;
    // The .env of an installed service must not close what these tests read.
    process.env.OAM_API_KEYS = '';
    process.env.OAM_METRICS_TOKEN = '';

    const prismaMock = {
      $connect: jest.fn().mockResolvedValue(undefined),
      $disconnect: jest.fn().mockResolvedValue(undefined),
      $queryRaw: jest.fn().mockResolvedValue([]),
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prismaMock),
      ),
      country: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue(null),
      },
      place: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
      },
      category: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      apiKey: {
        findMany: jest.fn(() => Promise.resolve(apiKeyRows)),
        update: jest.fn().mockResolvedValue({}),
      },
      apiKeyUsageDaily: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      geoJob: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      adminArea: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      locality: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const redisConnectionMock = {
      onModuleInit: jest.fn().mockResolvedValue(undefined),
      onModuleDestroy: jest.fn().mockResolvedValue(undefined),
      connectedClient: jest.fn().mockReturnValue(null),
      healthCheck: jest.fn().mockResolvedValue(false),
    };

    const osrmMock: Partial<OsrmRoutingProvider> = {
      route: jest.fn().mockResolvedValue({
        engine: 'osrm',
        routes: [
          {
            distanceMeters: 1850,
            durationSeconds: 210,
            geometry: {
              type: 'LineString',
              coordinates: [
                [-8.0028, 12.6392],
                [-7.99, 12.65],
              ],
            },
            legs: [
              {
                distanceMeters: 1850,
                durationSeconds: 210,
                maneuvers: [],
              },
            ],
          },
        ],
      }),
      matrix: jest.fn().mockResolvedValue({
        engine: 'osrm',
        durations: [[210]],
        distances: [[1850]],
      }),
      match: jest.fn().mockResolvedValue({
        engine: 'osrm',
        points: [],
        geometry: {
          type: 'LineString',
          coordinates: [
            [-8.0028, 12.6392],
            [-7.99, 12.65],
          ],
        },
        distanceMeters: 1850,
        confidence: 0.9,
      }),
      isochrone: jest.fn().mockResolvedValue({
        center: { latitude: 12.6392, longitude: -8.0028 },
        mode: 'driving',
        contours: [],
        engine: 'osrm',
      }),
      optimize: jest.fn().mockResolvedValue({
        engine: 'osrm',
        waypointOrder: [0, 1, 2],
        waypoints: [],
        route: {
          distanceMeters: 3400,
          durationSeconds: 420,
          geometry: {
            type: 'LineString',
            coordinates: [
              [-8.0028, 12.6392],
              [-7.99, 12.65],
              [-8.01, 12.62],
            ],
          },
          legs: [],
        },
      }),
      nearest: jest.fn().mockResolvedValue({
        engine: 'osrm',
        points: [
          {
            location: { latitude: 12.6392, longitude: -8.0028 },
            distanceMeters: 3.1,
            name: 'Avenue de la Nation',
          },
        ],
      }),
    };

    const basemapMock: Partial<BasemapReader> = {
      basemap: jest.fn().mockResolvedValue({
        version: '20261119T000000Z',
        meta: {
          provider: 'oam',
          schema: 'openmaptiles',
          maxzoom: 14,
          countries: ['ML'],
          builtAt: '2026-11-19T00:00:00.000Z',
        },
      }),
      tile: jest.fn().mockResolvedValue(null),
      fileInfo: jest.fn().mockResolvedValue(null),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(RedisConnection)
      .useValue(redisConnectionMock)
      .overrideProvider(OsrmRoutingProvider)
      .useValue(osrmMock)
      .overrideProvider(BasemapReader)
      .useValue(basemapMock)
      .compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureHttp(app as NestExpressApplication);
    await app.init();
  });

  afterEach(() => {
    setApiKeys([]);
  });

  afterAll(async () => {
    process.env = { ...savedEnv };
    await app?.close();
    rmSync(dataTmpDir, { recursive: true, force: true });
  });

  it('versions every route under /v1, except probes and the legal page', () => {
    const { router } = app.getHttpAdapter().getInstance() as {
      router: { stack: { route?: { path: string } }[] };
    };
    const paths = router.stack.flatMap(({ route }) => route?.path ?? []);
    expect(paths).toContain('/v1/places/search');
    const unversioned = paths.filter((path) => !/^\/v1(\/|$)/.test(path));
    expect([...new Set(unversioned)].sort()).toEqual([
      '/health',
      '/health/live',
      '/health/ready',
      '/legal',
      '/metrics',
    ]);
  });

  it('serves /health, /health/live, /health/ready, /v1/health, /v1, /v1/capabilities and Prometheus /metrics', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    await request(server).get('/health/live').expect(200, { status: 'ok' });

    const ready = await request(server).get('/health/ready').expect(200);
    expect((ready.body as { status: string }).status).toBe('ready');

    const health = await request(server).get('/health').expect(200);
    const healthBody = health.body as {
      status: string;
      countries: string[];
      services: {
        database: string;
        redis: string;
        basemap: string;
        osrm: string;
      };
    };
    expect(healthBody.status).toBe('ok');
    expect(Array.isArray(healthBody.countries)).toBe(true);
    expect(healthBody.services.database).toBe('ok');

    const v1Health = await request(server).get('/v1/health').expect(200);
    expect((v1Health.body as Envelope<{ status: string }>).data.status).toBe(
      'ok',
    );

    const legal = await request(server).get('/legal').expect(200);
    expect(legal.headers['content-type']).toContain('text/html');
    expect(legal.text).toContain('OpenStreetMap');
    expect(legal.text).toContain('OCHA');

    const root = await request(server).get('/v1').expect(200);
    const rootBody = root.body as Envelope<{
      resources: Record<string, string>;
    }>;
    expect(rootBody.data.resources.staticMap).toContain('/v1/maps/static');
    expect(rootBody.data.resources.offlinePacks).toBe('/v1/maps/offline/packs');

    const caps = await request(server).get('/v1/capabilities').expect(200);
    const capsBody = caps.body as Envelope<{
      features: Record<string, boolean>;
    }>;
    expect(capsBody.data.features).toMatchObject({
      offlineMaps: true,
      staticMaps: true,
      staticMapsRaster: true,
      routeOptimization: true,
      nearest: true,
      plusCodes: true,
      vectorTiles: true,
      routing: true,
      reverseGeocoding: true,
    });

    const metrics = await request(server).get('/metrics').expect(200);
    expect(metrics.text).toContain('oam_http_requests_total');
    expect(metrics.text).toContain('oam_process_uptime_seconds');
  });

  it('still answers at the addresses used before the families', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    const from = '12.6392,-8.0028';
    const former = await request(server)
      .get(`/v1/nearest?at=${from}`)
      .expect(200);
    const current = await request(server)
      .get(`/v1/routes/nearest?at=${from}`)
      .expect(200);
    expect((former.body as Envelope<unknown>).data).toEqual(
      (current.body as Envelope<unknown>).data,
    );
    expect(former.headers.link).toBe(
      '</v1/routes/nearest>; rel="successor-version"',
    );
    expect(current.headers.link).toBeUndefined();
  });

  it('turns a position into a Plus Code and back', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    const encoded = await request(server)
      .get('/v1/places/plus-codes?at=12.6392,-8.0028&near=12.649,-8.0')
      .expect(200);
    const { code, shortCode } = (
      encoded.body as Envelope<{ code: string; shortCode: string }>
    ).data;
    expect([code, shortCode]).toEqual(['7C4HJXQW+MV', 'JXQW+MV']);

    const decoded = await request(server)
      .get('/v1/places/plus-codes')
      .query({ code: shortCode, near: '12.649,-8.0' })
      .expect(200);
    expect((decoded.body as Envelope<{ code: string }>).data.code).toBe(code);
    await request(server)
      .get('/v1/places/plus-codes')
      .query({ code: shortCode })
      .expect(400);
  });

  it('resolves Plus Codes in GET /v1/places/geocode and POST /v1/places/geocode/batch', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    const bamakoCode = encodePlusCode(12.6392, -8.0028);

    const single = await request(server)
      .get(`/v1/places/geocode?q=${encodeURIComponent(bamakoCode)}`)
      .expect(200);
    const singleBody = single.body as Envelope<
      Array<{ location: { latitude: number; longitude: number } }>
    >;
    expect(singleBody.data[0].location.latitude).toBeCloseTo(12.6392, 2);
    expect(singleBody.data[0].location.longitude).toBeCloseTo(-8.0028, 2);

    const batch = await request(server)
      .post('/v1/places/geocode/batch')
      .send({ items: [{ q: bamakoCode }] })
      .expect(201);
    const batchBody = batch.body as Envelope<
      Array<{ results: Array<{ location: { longitude: number } }> }>
    >;
    expect(batchBody.data[0].results[0].location.longitude).toBeCloseTo(
      -8.0028,
      2,
    );
  });

  it('tells in `meta` when a car route replaced the requested mode', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    const modeFallback = {
      requested: 'truck',
      used: 'driving',
      message: 'computed for a car',
    };
    const osrm = app.get<unknown, Record<string, jest.Mock<Promise<object>>>>(
      OsrmRoutingProvider,
    );
    const from = '12.6392,-8.0028';
    const to = '12.65,-7.98';
    const calls: Array<[string, string]> = [
      ['route', `/v1/routes/directions?from=${from}&to=${to}`],
      ['route', `/v1/routes/navigation?from=${from}&to=${to}`],
      ['route', `/v1/routes/eta?from=${from}&to=${to}`],
      ['matrix', `/v1/routes/matrix?origins=${from}&destinations=${to}`],
      ['match', `/v1/routes/map-matching?path=${from};${to}`],
      ['isochrone', `/v1/routes/isochrone?center=${from}&contours=5`],
      ['optimize', `/v1/routes/optimize?waypoints=${from};${to}`],
      ['nearest', `/v1/routes/nearest?at=${from}`],
    ];

    for (const [method, url] of calls) {
      type Body = { data: object; meta: Record<string, unknown> };
      const served = await request(server).get(`${url}&mode=truck`).expect(200);
      expect((served.body as Body).meta).not.toHaveProperty('modeFallback');

      const usual = await osrm[method]();
      osrm[method].mockResolvedValueOnce({ ...usual, modeFallback });
      const replaced = await request(server)
        .get(`${url}&mode=truck`)
        .expect(200);
      expect((replaced.body as Body).meta.modeFallback).toEqual(modeFallback);
      expect((replaced.body as Body).data).not.toHaveProperty('modeFallback');
    }
  });

  it('renders SVG static maps, routing optimize/nearest & offline pack range', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    const svgRes = await request(server)
      .get(
        '/v1/maps/static?center=12.6392,-8.0028&zoom=13&size=320x200&markers=12.6392,-8.0028,%23E63946,A',
      )
      .expect(200);
    expect(svgRes.headers['content-type']).toContain('image/svg+xml');
    expect(svgRes.headers['content-security-policy']).toBe(
      "default-src 'none'; sandbox",
    );
    expect(svgRes.headers['x-content-type-options']).toBe('nosniff');
    const svgBody = Buffer.isBuffer(svgRes.body)
      ? svgRes.body.toString('utf8')
      : svgRes.text;
    expect(svgBody).toContain('<svg xmlns="http://www.w3.org/2000/svg"');

    const opt = await request(server)
      .post('/v1/routes/optimize')
      .send({
        waypoints: [
          { latitude: 12.6392, longitude: -8.0028 },
          { latitude: 12.65, longitude: -7.99 },
          { latitude: 12.62, longitude: -8.01 },
        ],
        mode: 'motorcycle',
      })
      .expect(201);
    const optBody = opt.body as Envelope<{ waypointOrder: number[] }>;
    expect(optBody.data.waypointOrder).toEqual([0, 1, 2]);

    const near = await request(server)
      .get('/v1/routes/nearest?at=12.6392,-8.0028')
      .expect(200);
    const nearBody = near.body as Envelope<{ points: Array<{ name: string }> }>;
    expect(nearBody.data.points[0].name).toBe('Avenue de la Nation');

    const packs = await request(server)
      .get('/v1/maps/offline/packs')
      .expect(200);
    const packsBody = packs.body as Envelope<Array<{ id: string }>>;
    expect(packsBody.data[0].id).toBe('bamako');

    const partial = await request(server)
      .get('/v1/maps/offline/packs/bamako/download')
      .set('Range', 'bytes=0-6')
      .expect(206);
    expect(partial.headers['content-range']).toMatch(/^bytes 0-6\//);

    const pngRes = await request(server)
      .get(
        '/v1/maps/static?center=12.6392,-8.0028&size=200x120&format=png&scale=2',
      )
      .expect(200);
    expect(pngRes.headers['content-type']).toContain('image/png');
    expect(Buffer.from(pngRes.body).subarray(0, 4)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    );

    const webpRes = await request(server)
      .get('/v1/maps/static?center=12.6392,-8.0028&size=200x120&format=webp')
      .expect(200);
    expect(webpRes.headers['content-type']).toContain('image/webp');
    expect(Buffer.from(webpRes.body).subarray(0, 4).toString('ascii')).toBe(
      'RIFF',
    );
  });

  it('serves protected console overview endpoint', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    process.env.OAM_ADMIN_TOKEN = 'adm_e2e_secret';

    await request(server).get('/v1/admin/console/overview').expect(401);

    const overview = await request(server)
      .get('/v1/admin/console/overview')
      .set('Authorization', 'Bearer adm_e2e_secret')
      .expect(200);
    const overviewBody = overview.body as {
      kpis: { countriesCatalog: number };
      capabilities: { routing: boolean };
    };
    expect(overviewBody.kpis.countriesCatalog).toBe(54);
    expect(overviewBody.capabilities.routing).toBe(true);

    // Closed without the token, even though `/metrics` can be open.
    await request(server).get('/v1/admin/console/metrics').expect(401);
    const metrics = await request(server)
      .get('/v1/admin/console/metrics')
      .set('Authorization', 'Bearer adm_e2e_secret')
      .expect(200);
    expect((metrics.body as { data: string }).data).toContain('# TYPE');

    delete process.env.OAM_ADMIN_TOKEN;
  });

  it('enforces scoped API keys, browser origins, and rate limits end-to-end', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    // A PUBLIC key without scopes gets the browser ones: no routing.
    setApiKeys([
      {
        secret: 'pk_e2e',
        kind: 'PUBLIC',
        allowedOrigins: ['maps.mali.org'],
        rpm: 2,
      },
      { secret: 'sk_style_cache_test' },
    ]);

    await request(server).get('/v1/places/geocode?q=7C4HJXQ9%2B22').expect(401);

    // Wrong Origin -> 403
    await request(server)
      .get('/v1/places/geocode?q=7C4HJXQ9%2B22')
      .set('Authorization', 'Bearer pk_e2e')
      .set('Origin', 'https://evil.example')
      .expect(403);

    // Public key lacks routing scope -> 403
    await request(server)
      .get('/v1/routes/nearest?at=12.6392,-8.0028')
      .set('Authorization', 'Bearer pk_e2e')
      .set('Origin', 'https://maps.mali.org')
      .expect(403);

    // Authorized origin & scope succeeds (1st & 2nd pass, 3rd rate-limited 429)
    await request(server)
      .get('/v1/places/geocode?q=7C4HJXQ9%2B22')
      .set('Authorization', 'Bearer pk_e2e')
      .set('Origin', 'https://maps.mali.org')
      .expect(200);
    await request(server)
      .get('/v1/places/geocode?q=7C4HJXQ9%2B22')
      .set('Authorization', 'Bearer pk_e2e')
      .set('Origin', 'https://maps.mali.org')
      .expect(200);
    await request(server)
      .get('/v1/places/geocode?q=7C4HJXQ9%2B22')
      .set('Authorization', 'Bearer pk_e2e')
      .set('Origin', 'https://maps.mali.org')
      .expect(429);

    // Authenticated map style must never be publicly cacheable (CRIT-01)
    const styleRes = await request(server)
      .get('/v1/maps/styles/light')
      .set('Authorization', 'Bearer sk_style_cache_test')
      .expect(200);
    expect(styleRes.headers['cache-control']).toBe('private, no-store');
    expect(styleRes.headers.vary).toContain('Authorization');
  });

  it('writes a key in the tile addresses only when it may be seen', async () => {
    setApiKeys([
      { secret: 'sk_style' },
      { secret: 'pk_style', kind: 'PUBLIC', scopes: ['styles', 'tiles'] },
    ]);
    const tiles = async (key: string, sent: 'header' | 'address') => {
      const call = request(app.getHttpServer() as App).get(
        `/v1/maps/styles/light${sent === 'address' ? `?key=${key}` : ''}`,
      );
      if (sent === 'header') call.set('Authorization', `Bearer ${key}`);
      const response = await call.expect(200);
      const { sources } = response.body as {
        sources: Record<string, { tiles: string[] }>;
      };
      return Object.values(sources).flatMap((source) => source.tiles);
    };

    const hidden = await tiles('sk_style', 'header');
    expect(hidden).toHaveLength(2);
    expect(hidden.join()).not.toContain('key');
    for (const url of [
      ...(await tiles('pk_style', 'header')),
      ...(await tiles('pk_style', 'address')),
    ]) {
      expect(url).toMatch(/\?key=pk_style(&v=\w+)?$/);
    }
    // Already in an address by the choice of the client: the map keeps working.
    for (const url of await tiles('sk_style', 'address')) {
      expect(url).toMatch(/\?key=sk_style(&v=\w+)?$/);
    }
  });

  it('counts a search along a route as 5, and refuses an impossible one', async () => {
    setApiKeys([{ secret: 'sk_route' }]);
    const search = (...coordinates: number[][]) =>
      request(app.getHttpServer() as App)
        .post('/v1/places/along-route')
        .set('Authorization', 'Bearer sk_route')
        .send({ route: { type: 'LineString', coordinates } });

    const found = await search([-8, 12.6], [-7.9, 12.7]).expect(201);
    expect(found.headers['x-ratelimit-remaining']).toBe('595');
    await search([0, 0], [180, 0]).expect(400);
    await search([0, 0], [500, 95]).expect(400);
  });

  it('keeps the administration open while others use up the limit', async () => {
    process.env.OAM_ADMIN_TOKEN = 'e2e-admin-token-of-32-characters!';
    const call = (token: string) =>
      request(app.getHttpServer() as App)
        .get('/v1/admin/geo/jobs/active')
        .set('Authorization', `Bearer ${token}`);

    // All from one address, like the visitors of the website.
    for (let i = 0; i < 30; i++) await call('wrong').expect(401);
    await call('wrong').expect(429);
    await call(process.env.OAM_ADMIN_TOKEN).expect(200);
  });
});
