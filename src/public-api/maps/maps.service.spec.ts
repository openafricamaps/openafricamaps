import { mkdir, mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import type { PrismaService } from '../../prisma/prisma.service';
import {
  metaFor,
  writeBasemapMeta,
  type BasemapMeta,
} from '../../tools/basemap-meta';
import { BASEMAP_FILE } from '../../tools/data-dir';
import { publishVersion } from '../../tools/versioned-dir';
import { PublicApiError } from '../public-api.errors';
import type { PublicGeoService } from '../public-geo.service';
import { BasemapReader } from './basemap.reader';
import { MapsService } from './maps.service';

const baseUrl = 'https://maps.example.org/v1';

function fakeGeo(codes: string[] = ['ML']): PublicGeoService {
  return {
    listCountries: jest.fn().mockResolvedValue(codes.map((code) => ({ code }))),
  } as unknown as PublicGeoService;
}

function fakeReader(
  meta: BasemapMeta | null,
  version = '20261116T090000Z',
): BasemapReader {
  return {
    basemap: jest.fn().mockResolvedValue(meta ? { version, meta } : null),
  } as unknown as BasemapReader;
}

function minimalPmTiles(): Buffer {
  const buf = Buffer.alloc(128);
  buf.write('PMTiles', 0);
  buf[7] = 3;
  buf.writeBigUInt64LE(127n, 8);
  buf.writeBigUInt64LE(1n, 16);
  buf[97] = 1; // internalCompression: none
  return buf;
}

describe('MapsService style selection by active basemap meta.json', () => {
  const savedProvider = process.env.OAM_BASEMAP_PROVIDER;
  afterEach(() => {
    if (savedProvider === undefined) delete process.env.OAM_BASEMAP_PROVIDER;
    else process.env.OAM_BASEMAP_PROVIDER = savedProvider;
  });

  it('offers OAM light and dark when the served basemap is oam', async () => {
    // Even if env was switched to protomaps, the served basemap's meta.json wins.
    process.env.OAM_BASEMAP_PROVIDER = 'protomaps';
    const service = new MapsService(
      fakeGeo(),
      fakeReader(metaFor('oam')),
      {} as PrismaService,
    );

    const catalogue = await service.catalogue(baseUrl);
    expect(catalogue.map((s) => s.id)).toEqual(['light', 'dark']);

    const style = await service.style('light', baseUrl, { lang: 'fr' });
    expect(style.name).toBe('OpenAfricaMaps Light');

    const meta = (await service.metadata(baseUrl)) as {
      basemap: { provider: string; schema: string; maxzoom: number };
      sprites?: string;
    };
    expect(meta.basemap.provider).toBe('oam');
    expect(meta.basemap.schema).toBe('openmaptiles');
    expect(meta.basemap.maxzoom).toBe(14);
    expect(meta.sprites).toBe(
      'https://maps.example.org/static/maps/sprites/oam/{flavor}',
    );
  });

  it('refuses Protomaps-only styles when oam is served, listing valid styles', async () => {
    const service = new MapsService(
      fakeGeo(),
      fakeReader(metaFor('oam')),
      {} as PrismaService,
    );

    await expect(service.style('white', baseUrl, {})).rejects.toThrow(
      PublicApiError,
    );
    await expect(service.style('grayscale', baseUrl, {})).rejects.toThrow(
      /not available.*oam.*Available styles: light, dark/i,
    );
  });

  it('offers the five Protomaps styles when the served basemap is protomaps', async () => {
    process.env.OAM_BASEMAP_PROVIDER = 'oam';
    const protomapsMeta = metaFor('protomaps', {
      source: { build: '20261116.pmtiles', version: '4.15.2' },
      bbox: [-12.5, 9.5, 4.5, 25.5],
    });
    const service = new MapsService(
      fakeGeo(),
      fakeReader(protomapsMeta),
      {} as PrismaService,
    );

    const catalogue = await service.catalogue(baseUrl);
    expect(catalogue.map((s) => s.id)).toEqual([
      'light',
      'dark',
      'white',
      'grayscale',
      'black',
    ]);

    const style = await service.style('white', baseUrl, { lang: 'ar' });
    expect(style.name).toBe('Protomaps White');

    const meta = (await service.metadata(baseUrl)) as {
      basemap: {
        provider: string;
        schema: string;
        maxzoom: number;
        bbox?: number[];
      };
      sprites?: string;
    };
    expect(meta.basemap.provider).toBe('protomaps');
    expect(meta.basemap.schema).toBe('protomaps-v4');
    expect(meta.basemap.maxzoom).toBe(15);
    expect(meta.basemap.bbox).toEqual([-12.5, 9.5, 4.5, 25.5]);
    expect(meta.sprites).toBe(
      'https://maps.example.org/static/maps/sprites/protomaps/{flavor}',
    );
  });

  it('refuses OAM-only aliases when protomaps is served, listing valid styles', async () => {
    const service = new MapsService(
      fakeGeo(),
      fakeReader(metaFor('protomaps')),
      {} as PrismaService,
    );

    await expect(service.style('standard', baseUrl, {})).rejects.toThrow(
      /not available.*protomaps.*Available styles: light, dark, white, grayscale, black/i,
    );
  });

  it('uses configuredProvider when no basemap has been built yet', async () => {
    process.env.OAM_BASEMAP_PROVIDER = 'protomaps';
    const service = new MapsService(
      fakeGeo(),
      fakeReader(null),
      {} as PrismaService,
    );
    expect((await service.catalogue(baseUrl)).map((s) => s.id)).toEqual([
      'light',
      'dark',
      'white',
      'grayscale',
      'black',
    ]);
  });
});

describe('BasemapReader reading meta.json from data/tiles', () => {
  const savedDataDir = process.env.OAM_DATA_DIR;
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'oam-reader-'));
    process.env.OAM_DATA_DIR = dir;
  });

  afterEach(async () => {
    if (savedDataDir === undefined) delete process.env.OAM_DATA_DIR;
    else process.env.OAM_DATA_DIR = savedDataDir;
    await rm(dir, { recursive: true, force: true });
  });

  it('reads meta.json beside basemap.pmtiles and picks up new versions', async () => {
    const tilesRoot = join(dir, 'tiles');
    const v1 = '20261116T010000Z';
    await mkdir(join(tilesRoot, v1), { recursive: true });
    await writeFile(join(tilesRoot, v1, BASEMAP_FILE), minimalPmTiles());
    await writeBasemapMeta(join(tilesRoot, v1), metaFor('protomaps'));
    await publishVersion(tilesRoot, v1);

    const reader = new BasemapReader();
    const opened = await reader.basemap();
    expect(opened?.version).toBe(v1);
    expect(opened?.meta.provider).toBe('protomaps');
    expect(opened?.meta.schema).toBe('protomaps-v4');
    await reader.onModuleDestroy();
  });

  it('exposes satellite and hybrid styles only when a satellite source is available', async () => {
    const satReader = {
      isAvailable: jest.fn().mockResolvedValue(true),
      descriptor: jest.fn().mockResolvedValue({
        available: true,
        tiles: 'https://sat.example/{z}/{x}/{y}.jpg',
        maxzoom: 14,
        attribution: '© Sentinel-2',
      }),
    };
    const service = new MapsService(
      fakeGeo(),
      fakeReader(metaFor('oam')),
      {} as PrismaService,
      undefined,
      satReader as unknown as import('./satellite.reader').SatelliteReader,
    );

    const catalogue = await service.catalogue(baseUrl);
    expect(catalogue.map((s) => s.id)).toEqual([
      'light',
      'dark',
      'satellite',
      'hybrid',
    ]);
    const hybrid = await service.style('hybrid', baseUrl, { lang: 'fr' });
    expect(hybrid.name).toBe('OpenAfricaMaps Hybrid');
    const meta = (await service.metadata(baseUrl)) as {
      satellite: { available: boolean };
    };
    expect(meta.satellite.available).toBe(true);
  });

  it('refuses a version whose meta.json is damaged', async () => {
    const tilesRoot = join(dir, 'tiles');
    const bad = '20261116T020000Z';
    await mkdir(join(tilesRoot, bad), { recursive: true });
    await writeFile(join(tilesRoot, bad, BASEMAP_FILE), minimalPmTiles());
    await writeFile(join(tilesRoot, bad, 'meta.json'), '{"provider":');
    await publishVersion(tilesRoot, bad);

    const reader = new BasemapReader();
    await expect(reader.basemap()).resolves.toBeNull();
    await reader.onModuleDestroy();
  });
});
