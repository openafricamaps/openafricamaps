import { mkdtemp, readdir, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { gzipSync } from 'zlib';
import { downloadFile } from '../../sync/pbf/resumable-download';
import {
  forgetOwnBoundaries,
  keepOwnBoundaries,
  loadBoundaries,
} from './boundary-store';

jest.mock('../../sync/pbf/resumable-download');

const file = (name: string, country?: string) =>
  JSON.stringify({
    type: 'FeatureCollection',
    openafricamaps: { country },
    features: [
      {
        properties: { level: 1, name },
        geometry: { type: 'Polygon', coordinates: [[[-8, 12]]] },
      },
    ],
  });

describe('Where the boundaries of a country come from', () => {
  const before = process.env.OAM_DATA_DIR;
  const download = jest.mocked(downloadFile);
  let folder: string;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'oam-boundaries-'));
    process.env.OAM_DATA_DIR = folder;
    download.mockReset().mockImplementation(async (_url, path) => {
      await writeFile(path, gzipSync(file('Ours', 'ML')));
      return null;
    });
  });
  afterEach(async () => {
    if (before === undefined) delete process.env.OAM_DATA_DIR;
    else process.env.OAM_DATA_DIR = before;
    await rm(folder, { recursive: true, force: true });
  });

  const names = async () =>
    (await loadBoundaries('ML')).areas.map((area) => area.name);

  it('downloads ours', async () => {
    await expect(names()).resolves.toEqual(['Ours']);
    expect(download.mock.calls[0][0]).toMatch(/\/boundaries\/ml\.geojson\.gz$/);
  });

  it('uses those of the operator until they go back to ours', async () => {
    const mine = join(folder, 'mine.geojson');
    await writeFile(mine, file('Mine'));
    await keepOwnBoundaries('ML', [mine]);
    await expect(names()).resolves.toEqual(['Mine']);
    expect(download).not.toHaveBeenCalled();

    await forgetOwnBoundaries('ML');
    await expect(names()).resolves.toEqual(['Ours']);
  });

  it('keeps nothing of a file that is not usable', async () => {
    const mine = join(folder, 'mine.geojson');
    await writeFile(mine, file('Dakar', 'SN'));
    await expect(keepOwnBoundaries('ML', [mine])).rejects.toThrow(
      'the file of SN, not of ML',
    );
    await expect(readdir(folder)).resolves.toEqual(['mine.geojson']);
  });

  it('goes on with the last download when the site does not answer', async () => {
    await names();
    download.mockRejectedValue(new Error('fetch failed'));
    await expect(names()).resolves.toEqual(['Ours']);
  });

  it('says what to do when there is no file', async () => {
    download.mockRejectedValue(new Error('HTTP 404.'));
    await expect(names()).rejects.toThrow('oam boundaries ml <file>');
  });
});
