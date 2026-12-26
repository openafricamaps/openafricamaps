import { OamClient } from '@openafricamaps/sdk';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TurboModuleRegistry } from 'react-native';
import { OfflineDownloadError, OfflineMaps } from '../src/offline';
import { fakeFiles } from './support/fake-native';
import { fakeServer } from './support/fake-server';

jest.mock(
  '@op-engineering/op-sqlite',
  () =>
    jest.requireActual<typeof import('./support/fake-native')>(
      './support/fake-native',
    ).fakeSqlite,
);

const BAMAKO = [12.6392, -8.0028] as const;
const NEWER = '2026-02-01T00:00:00.000Z';

let server: Awaited<ReturnType<typeof fakeServer>>;
let documents: string;

const maps = () =>
  new OfflineMaps(
    new OamClient({ baseUrl: server.url, apiKey: 'secret' }),
    documents,
  );
const file = (...path: string[]) => join(documents, 'openafricamaps', ...path);

beforeAll(() => {
  jest
    .spyOn(TurboModuleRegistry, 'get')
    .mockReturnValue(fakeFiles('/never-used'));
});
beforeEach(async () => {
  server = await fakeServer();
  documents = mkdtempSync(join(tmpdir(), 'oam-offline-')).replace(/\\/g, '/');
});
afterEach(async () => {
  jest.useRealTimers();
  await server.close();
  rmSync(documents, { recursive: true, force: true });
});

it('gives a style that reads nothing from the network', async () => {
  const steps: number[] = [];
  const area = await maps().download(server.pack(), {
    onProgress: (done) => steps.push(done),
  });
  expect(steps.at(-1)).toBe(1);
  expect(steps).toEqual([...steps].sort((a, b) => a - b));

  const text = area.style();
  expect(text).not.toContain('http');
  expect(text).not.toContain('secret');
  const style = JSON.parse(text) as {
    layers: { id: string }[];
    glyphs: string;
    sprite: string;
    sources: { basemap: { url: string; maxzoom: number } };
  };
  expect(style.layers.map(({ id }) => id)).toEqual(['background', 'roads']);
  expect(Object.keys(style.sources)).toEqual(['basemap']);
  expect(style.sources.basemap.url).toMatch(
    /^pmtiles:\/\/file:\/\/.+\/packs\/bamako\/map\.pmtiles$/,
  );
  expect(style.sources.basemap.maxzoom).toBe(14);
  expect(style.glyphs).toMatch(
    /^file:.+\/fonts\/\{fontstack\}\/\{range\}\.pbf$/,
  );
  expect(style.sprite).toMatch(/\/packs\/bamako\/sprite-light$/);
  expect(() => area.style('black')).toThrow('not downloaded');

  expect(readdirSync(file('fonts')).sort()).toEqual([
    'Noto Sans Medium',
    'Noto Sans Regular',
  ]);
  const fonts = file('fonts', 'Noto Sans Medium');
  expect(readFileSync(join(fonts, '0-255.pbf'), 'utf8')).toBe('letters');
  // Not on the server: an empty file, or the map would lose its names.
  expect(statSync(join(fonts, '1536-1791.pbf')).size).toBe(0);
  expect(existsSync(file('downloads', 'bamako'))).toBe(false);
});

it('sends the key in a header and writes it nowhere', async () => {
  await maps().download(server.pack());
  expect(server.seen.every(({ key }) => key === 'Bearer secret')).toBe(true);
  expect(server.seen.some(({ path }) => path.includes('secret'))).toBe(false);
  const folder = file('packs', 'bamako');
  for (const name of readdirSync(folder)) {
    if (!name.endsWith('.json')) continue;
    // The addresses of the server's own style are replaced when it is read.
    expect(readFileSync(join(folder, name), 'utf8')).not.toContain('secret');
  }
});

it('finds what is installed, and shares the letters', async () => {
  await maps().download(server.pack());
  const newer = server.pack(NEWER);
  const [area] = await maps().installed();
  expect(area.pack.name).toBe('Bamako');
  expect(area.isOlderThan(newer)).toBe(true);
  expect(area.contains(BAMAKO)).toBe(true);
  expect(area.contains([14.7, -17.4])).toBe(false);

  server.seen.length = 0;
  await maps().download(newer);
  expect(server.seen.filter(({ path }) => path.includes('fonts'))).toEqual([]);
  expect((await maps().installed())[0].isOlderThan(newer)).toBe(false);

  await maps().delete('bamako');
  expect(await maps().installed()).toEqual([]);
});

it('goes on after a cut', async () => {
  server.answerMap = (_request, response) => {
    response.writeHead(200, { etag: `"${server.pack().sha256}"` });
    response.write(server.map.subarray(0, 60_000), () => response.destroy());
  };
  await expect(maps().download(server.pack())).rejects.toThrow(
    OfflineDownloadError,
  );
  expect(await maps().installed()).toEqual([]);

  server.answerMap = null;
  server.seen.length = 0;
  const steps: number[] = [];
  await maps().download(server.pack(), {
    onProgress: (done) => steps.push(done),
  });
  expect(server.seen[0].range).toBe('bytes=60000-');
  expect(steps[0]).toBeGreaterThan(0.2);
  expect(readFileSync(file('packs', 'bamako', 'map.pmtiles'))).toEqual(
    server.map,
  );
});

it('goes on after a stop', async () => {
  const stop = new AbortController();
  server.answerMap = (_request, response) => {
    // The rest never comes.
    response.writeHead(200, { etag: `"${server.pack().sha256}"` });
    response.write(server.map.subarray(0, 60_000));
  };
  await expect(
    maps().download(server.pack(), {
      signal: stop.signal,
      onProgress: () => stop.abort(),
    }),
  ).rejects.toThrow('Stopped.');
  server.answerMap = null;
  server.seen.length = 0;
  await maps().download(server.pack());
  expect(server.seen[0].range).toMatch(/^bytes=\d+-$/);

  server.seen.length = 0;
  await expect(
    maps().download(server.pack(NEWER), { signal: stop.signal }),
  ).rejects.toThrow('Stopped.');
  expect(server.seen).toEqual([]);
});

it('gives up a connection that stays silent', async () => {
  jest.useFakeTimers({
    doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
  });
  const asked = new Promise<void>((resolve) => {
    server.answerMap = () => resolve();
  });
  const download = expect(maps().download(server.pack())).rejects.toThrow(
    'Nothing received for 30 s.',
  );
  await asked;
  jest.advanceTimersByTime(30_000);
  await download;
});

it('refuses a file that is not the one announced', async () => {
  await maps().download(server.pack());
  server.answerMap = (_request, response) => response.end('something else');
  await expect(maps().download(server.pack(NEWER))).rejects.toThrow(
    'not the one announced',
  );
  // The version already there still works.
  const [area] = await maps().installed();
  expect(await area.search('gabriel')).toHaveLength(1);
  await area.close();
});

it('says what the server refused, without the key', async () => {
  server.answerMap = (_request, response) => response.writeHead(403).end('no');
  const error: unknown = await maps()
    .download(server.pack())
    .catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(OfflineDownloadError);
  expect(error).toMatchObject({ status: 403, message: 'HTTP 403.' });
  expect(JSON.stringify(error)).not.toContain('secret');
});

it('downloads an area once at a time', async () => {
  const first = maps().download(server.pack());
  await expect(maps().download(server.pack())).rejects.toThrow('already');
  await first;
});

it('refuses an id that leaves its folder', async () => {
  const pack = { ...server.pack(), id: '../other' };
  await expect(maps().download(pack)).rejects.toThrow('Invalid pack id');
  await expect(maps().delete('..')).rejects.toThrow('Invalid pack id');
});

it('searches by name and around a point', async () => {
  const area = await maps().download(server.pack());
  const ids = (results: { id: string }[]) => results.map(({ id }) => id);

  const [hospital] = await area.search('HOPITAL gab', { near: BAMAKO });
  expect(hospital).toMatchObject({
    id: 'n1',
    kind: 'place',
    name: 'Hôpital Gabriel Touré',
    countryCode: 'ML',
    address: null,
  });
  expect(hospital.distanceMeters).toBeCloseTo(1201, -1);
  // One line per street, not per piece.
  expect(await area.search('rue 14')).toHaveLength(1);
  expect((await area.search('rue 14'))[0].distanceMeters).toBeNull();
  expect(await area.search('" - ')).toEqual([]);
  expect(await area.search('a"b')).toEqual([]);

  const category = 'pharmacie';
  expect(ids(await area.nearby(BAMAKO, { category }))).toEqual(['near', 'far']);
  expect(
    ids(await area.nearby(BAMAKO, { category, radiusMeters: 500 })),
  ).toEqual(['near']);
  expect(await area.suggest('gabriel')).toEqual([
    {
      id: 'n1',
      name: 'Hôpital Gabriel Touré',
      detail: 'Commune III',
      point: { latitude: 12.65, longitude: -8.0028 },
    },
  ]);
  await area.close();
  // Opens again by itself.
  expect(await area.search('gabriel')).toHaveLength(1);
  await area.close();
});

it('works without the search', async () => {
  const pack = { ...server.pack(), search: undefined };
  const area = await maps().download(pack);
  await expect(area.search('gabriel')).rejects.toThrow('no search database');
  await area.close();
});
