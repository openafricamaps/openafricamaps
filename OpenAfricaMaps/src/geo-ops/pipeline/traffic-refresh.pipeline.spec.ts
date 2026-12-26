import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { forkDataset } from './traffic-refresh.pipeline';

describe('forkDataset', () => {
  const previousDataDir = process.env.OAM_DATA_DIR;
  let root: string;
  const file = (version: string, name: string) =>
    join(root, 'osrm', 'car', version, name);

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'oam-fork-'));
    process.env.OAM_DATA_DIR = root;
    await mkdir(join(root, 'osrm', 'car', 'v1'), { recursive: true });
    for (const name of ['ebg', 'geometry', 'cell_metrics', 'mldgr']) {
      await writeFile(file('v1', `car.osrm.${name}`), `v1 ${name}`);
    }
  });

  afterEach(async () => {
    if (previousDataDir === undefined) delete process.env.OAM_DATA_DIR;
    else process.env.OAM_DATA_DIR = previousDataDir;
    await rm(root, { recursive: true, force: true });
  });

  it('leaves out what osrm-customize regenerates', async () => {
    await forkDataset('car', 'v1', 'v2');
    expect((await readdir(join(root, 'osrm', 'car', 'v2'))).sort()).toEqual([
      'car.osrm.ebg',
      'car.osrm.geometry',
      'car.osrm.geometry.pristine',
    ]);
  });

  it('never lets a write reach the version in service', async () => {
    await forkDataset('car', 'v1', 'v2');
    await writeFile(file('v2', 'car.osrm.geometry'), 'with speeds');
    expect(await readFile(file('v1', 'car.osrm.geometry'), 'utf8')).toBe(
      'v1 geometry',
    );
    expect(
      await readFile(file('v2', 'car.osrm.geometry.pristine'), 'utf8'),
    ).toBe('v1 geometry');
  });

  it('starts again from the speed-free geometry at every refresh', async () => {
    await forkDataset('car', 'v1', 'v2');
    await writeFile(file('v2', 'car.osrm.geometry'), 'with speeds');
    await forkDataset('car', 'v2', 'v3');
    expect(await readFile(file('v3', 'car.osrm.geometry'), 'utf8')).toBe(
      'v1 geometry',
    );
  });
});
