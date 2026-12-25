import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PublicExceptionFilter } from '../filters/public-exception.filter';
import { ApiKeyGuard } from '../guards/api-key.guard';
import { OfflinePacksService } from '../offline/offline-packs.service';
import { PublicOfflineController } from './offline.controller';

const TILES = 'PMTiles-archive';
const SEARCH = 'SQLite format 3 database';

const LEGACY_META = {
  id: 'kati',
  name: 'Kati',
  bbox: [-8.1, 12.7, -8, 12.8],
  maxzoom: 14,
  sizeBytes: TILES.length,
  sha256: 'kati-tiles',
  createdAt: '2026-11-19T00:00:00.000Z',
  fileName: 'kati.pmtiles',
};
const META = {
  ...LEGACY_META,
  id: 'bamako',
  name: 'Bamako',
  sha256: 'bamako-tiles',
  fileName: 'bamako.pmtiles',
  search: {
    fileName: 'bamako.search.sqlite',
    sizeBytes: SEARCH.length,
    sha256: 'bamako-search',
    schemaVersion: 1,
    counts: { localities: 1, streets: 2, places: 3 },
  },
};

describe('PublicOfflineController', () => {
  const savedDataDir = process.env.OAM_DATA_DIR;
  let root: string;
  let app: INestApplication;
  const get = (path: string) =>
    request(app.getHttpServer() as Server).get(`/maps/offline/packs${path}`);

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'oam-offline-'));
    process.env.OAM_DATA_DIR = root;
    const offline = join(root, 'offline');
    mkdirSync(offline);
    writeFileSync(join(offline, 'bamako.meta.json'), JSON.stringify(META));
    writeFileSync(join(offline, 'bamako.pmtiles'), TILES);
    writeFileSync(join(offline, 'bamako.search.sqlite'), SEARCH);
    writeFileSync(join(offline, 'kati.meta.json'), JSON.stringify(LEGACY_META));
    writeFileSync(join(offline, 'kati.pmtiles'), TILES);
    // Announced by its metadata, deleted from the disk.
    writeFileSync(
      join(offline, 'segou.meta.json'),
      JSON.stringify({ ...META, id: 'segou' }),
    );

    const module = await Test.createTestingModule({
      controllers: [PublicOfflineController],
      providers: [OfflinePacksService],
    })
      .overrideGuard(ApiKeyGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new PublicExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (savedDataDir === undefined) delete process.env.OAM_DATA_DIR;
    else process.env.OAM_DATA_DIR = savedDataDir;
    rmSync(root, { recursive: true, force: true });
  });

  it('lists packs with a search URL, and older packs without one', async () => {
    const response = await get('').expect(200);
    const [bamako, kati] = (
      response.body as { data: Record<string, unknown>[] }
    ).data;
    expect(bamako.downloadUrl).toMatch(
      /\/v1\/maps\/offline\/packs\/bamako\/download$/,
    );
    expect(bamako.searchUrl).toMatch(
      /\/v1\/maps\/offline\/packs\/bamako\/search$/,
    );
    expect(bamako.search).toEqual(META.search);
    expect(kati).toMatchObject(LEGACY_META);
    expect(kati).not.toHaveProperty('search');
    expect(kati).not.toHaveProperty('searchUrl');
  });

  it.each([
    ['download', 'bamako.pmtiles', 'application/vnd.pmtiles', TILES],
    ['search', 'bamako.search.sqlite', 'application/vnd.sqlite3', SEARCH],
  ])(
    'serves /%s whole, by range and revalidated',
    async (route, name, type, content) => {
      const url = `/bamako/${route}`;
      const whole = await get(url).responseType('blob').expect(200);
      expect((whole.body as Buffer).toString()).toBe(content);
      expect(whole.headers).toMatchObject({
        'accept-ranges': 'bytes',
        'content-type': type,
        'content-length': String(content.length),
        'content-disposition': `attachment; filename="${name}"`,
      });

      const size = content.length;
      for (const [range, start, end] of [
        ['bytes=0-5', 0, 5],
        ['bytes=7-', 7, size - 1],
        ['bytes=-4', size - 4, size - 1],
        ['bytes=3-9999', 3, size - 1],
      ] as const) {
        const part = await get(url)
          .set('Range', range)
          .responseType('blob')
          .expect(206)
          .expect('Content-Range', `bytes ${start}-${end}/${size}`);
        expect((part.body as Buffer).toString()).toBe(
          content.slice(start, end + 1),
        );
      }
      for (const range of ['bytes=9999-', 'bytes=5-2', 'bytes=-0', 'bytes=-']) {
        await get(url)
          .set('Range', range)
          .expect(416)
          .expect('Content-Range', `bytes */${size}`);
      }

      await get(url).set('If-None-Match', whole.headers.etag).expect(304);
      await get(url).set('If-None-Match', '"other"').expect(200);
    },
  );

  it('restarts a resumed download when the pack was rebuilt meanwhile', async () => {
    const resume = (etag: string) =>
      get('/bamako/search').set('Range', 'bytes=6-').set('If-Range', etag);
    await resume('"bamako-search"').expect(206);
    await resume('"previous-build"').expect(200);
  });

  it('still downloads a pack built without a search database', async () => {
    await get('/kati/download').expect(200).expect('ETag', '"kati-tiles"');
    const response = await get('/kati/search').expect(404);
    expect(response.body).toMatchObject({
      error: { code: 'RESOURCE_NOT_FOUND' },
    });
  });

  it.each(['/unknown/search', '/segou/search', '/segou/download'])(
    'answers 404 for %s',
    async (path) => {
      await get(path).expect(404);
    },
  );

  it('rejects an id that is not a pack identifier', async () => {
    await get('/..%2Fbamako/search').expect(400);
  });
});
