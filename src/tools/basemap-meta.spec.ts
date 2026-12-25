import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  configuredProvider,
  LEGACY_META,
  metaFor,
  parseBasemapMeta,
  readBasemapMeta,
  writeBasemapMeta,
} from './basemap-meta';

describe('configuredProvider', () => {
  it('defaults to protomaps, like docker-compose.yml', () => {
    expect(configuredProvider({})).toBe('protomaps');
    expect(configuredProvider({ OAM_BASEMAP_PROVIDER: ' ' })).toBe('protomaps');
  });

  it('accepts our own basemap, case-insensitively', () => {
    expect(configuredProvider({ OAM_BASEMAP_PROVIDER: 'OAM' })).toBe('oam');
  });

  it('refuses a typo rather than building the other basemap', () => {
    expect(() =>
      configuredProvider({ OAM_BASEMAP_PROVIDER: 'protomap' }),
    ).toThrow(/protomap/);
  });
});

describe('parseBasemapMeta', () => {
  it('accepts what the worker writes', () => {
    const meta = metaFor('protomaps', {
      source: { build: '20261116.pmtiles', version: '4.15.2' },
      bbox: [-12.5, 9.5, 4.5, 25.5],
    });
    expect(parseBasemapMeta(JSON.parse(JSON.stringify(meta)))).toEqual(meta);
    expect(meta).toMatchObject({ schema: 'protomaps-v4', maxzoom: 15 });
    expect(metaFor('oam')).toMatchObject({
      schema: 'openmaptiles',
      maxzoom: 14,
    });
  });

  it('refuses a provider and schema that do not match', () => {
    expect(() =>
      parseBasemapMeta({
        provider: 'oam',
        schema: 'protomaps-v4',
        maxzoom: 14,
      }),
    ).toThrow(/does not match/);
    expect(() =>
      parseBasemapMeta({ provider: 'x', schema: 'openmaptiles', maxzoom: 14 }),
    ).toThrow(/unknown basemap provider/);
    expect(() =>
      parseBasemapMeta({
        provider: 'oam',
        schema: 'openmaptiles',
        maxzoom: 22,
      }),
    ).toThrow(/maxzoom/);
  });
});

describe('readBasemapMeta', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'oam-meta-'));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('reads builds older than meta.json as OpenAfricaMaps basemaps', async () => {
    await expect(readBasemapMeta(dir)).resolves.toEqual(LEGACY_META);
  });

  it('round-trips the file written by the worker', async () => {
    const meta = metaFor('protomaps');
    await writeBasemapMeta(dir, meta);
    await expect(readBasemapMeta(dir)).resolves.toEqual(meta);
  });

  it('throws on a damaged file instead of guessing', async () => {
    await writeFile(join(dir, 'meta.json'), '{"provider":');
    await expect(readBasemapMeta(dir)).rejects.toThrow();
  });
});
