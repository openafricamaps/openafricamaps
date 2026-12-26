/**
 * Offline maps with a real pack, on a running service. It only reads:
 *   OAM_URL=http://localhost:3005 pnpm test live
 */
import { OamClient } from '@openafricamaps/sdk';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TurboModuleRegistry } from 'react-native';
import { OfflineMaps } from '../src/offline';
import { fakeFiles } from './support/fake-native';

jest.mock(
  '@op-engineering/op-sqlite',
  () =>
    jest.requireActual<typeof import('./support/fake-native')>(
      './support/fake-native',
    ).fakeSqlite,
);

const { OAM_URL } = process.env;

(OAM_URL ? it : it.skip)('installs and searches a real pack', async () => {
  const documents = mkdtempSync(join(tmpdir(), 'oam-live-')).replace(
    /\\/g,
    '/',
  );
  const native = fakeFiles(documents);
  const asked = jest.spyOn(native, 'fetchBlob');
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(native);
  try {
    const oam = new OamClient({ baseUrl: OAM_URL! });
    const maps = new OfflineMaps(oam);
    const [pack] = (await oam.offlinePacks()).data;

    const stop = new AbortController();
    await expect(
      maps.download(pack, {
        signal: stop.signal,
        onProgress: (done) => done > 0.1 && stop.abort(),
      }),
    ).rejects.toThrow('Stopped.');
    asked.mockClear();

    const area = await maps.download(pack, { lang: 'fr' });
    expect(asked.mock.calls[0][0].range?.from).toBeGreaterThan(0);
    const folder = `${documents}/openafricamaps/packs/${pack.id}`;
    expect(statSync(`${folder}/map.pmtiles`).size).toBe(pack.sizeBytes);
    // The credits and the legal page keep their links.
    expect(area.style()).not.toMatch(/"(url|tiles|glyphs|sprite)":\[?"http/);
    const found = await area.search('pharmacie', { near: area.center });
    expect(found.length).toBeGreaterThan(0);
    const around = await area.nearby(area.center, { radiusMeters: 5000 });
    expect(around.length).toBeGreaterThan(0);
    console.log(
      `${pack.id}: ${found.length} results, closest place: ${around[0].name}`,
    );
    await area.close();
  } finally {
    rmSync(documents, { recursive: true, force: true });
  }
});
