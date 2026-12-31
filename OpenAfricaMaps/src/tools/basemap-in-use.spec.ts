import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { basemapInUse, newestBasemaps } from './basemap-in-use';
import {
  metaFor,
  writeBasemapMeta,
  type BasemapProvider,
} from './basemap-meta';
import { BASEMAP_FILE } from './data-dir';
import { publishVersion } from './versioned-dir';

describe('basemapInUse', () => {
  const saved = { ...process.env };
  let root: string;
  beforeEach(() => {
    const dir = mkdtempSync(join(tmpdir(), 'oam-basemaps-'));
    process.env.OAM_DATA_DIR = dir;
    root = join(dir, 'tiles');
  });
  afterEach(() => {
    rmSync(process.env.OAM_DATA_DIR!, { recursive: true, force: true });
    process.env = { ...saved };
  });

  async function build(version: string, provider?: BasemapProvider) {
    mkdirSync(join(root, version), { recursive: true });
    writeFileSync(join(root, version, BASEMAP_FILE), '');
    if (provider)
      await writeBasemapMeta(join(root, version), metaFor(provider));
  }
  const choose = (provider: BasemapProvider) => {
    process.env.OAM_BASEMAP_PROVIDER = provider;
  };

  it('goes from one provider to the other, and back, without a build', async () => {
    await build('20261101T000000Z', 'protomaps');
    await build('20261102T000000Z', 'protomaps');
    await build('20261103T000000Z', 'oam');
    await publishVersion(root, '20261103T000000Z');
    choose('oam');
    expect(await basemapInUse()).toBe('20261103T000000Z');
    choose('protomaps');
    expect(await basemapInUse()).toBe('20261102T000000Z');
  });

  it('keeps the former map until the chosen one is finished', async () => {
    await build('20261101T000000Z', 'protomaps');
    await publishVersion(root, '20261101T000000Z');
    choose('oam');
    await build('20261102T000000Z'); // Being built: no label yet.
    expect(await basemapInUse()).toBe('20261101T000000Z');
    expect(await newestBasemaps()).toEqual({ protomaps: '20261101T000000Z' });
  });

  it('serves nothing before the first build', async () => {
    expect(await basemapInUse()).toBeNull();
  });
});
