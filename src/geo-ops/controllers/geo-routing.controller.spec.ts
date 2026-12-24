import { mkdtemp, readFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import type { GeoJobLauncherService } from '../countries/geo-job-launcher.service';
import { GeoRoutingController } from './geo-routing.controller';

describe('GeoRoutingController', () => {
  const previous = process.env.OAM_DATA_DIR;
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'oam-traffic-'));
    process.env.OAM_DATA_DIR = dir;
  });

  afterEach(async () => {
    if (previous === undefined) delete process.env.OAM_DATA_DIR;
    else process.env.OAM_DATA_DIR = previous;
    await rm(dir, { recursive: true, force: true });
  });

  it('writes the speeds in data/traffic and queues a refresh', async () => {
    const launcher = {
      startTrafficRefresh: jest.fn().mockResolvedValue({ id: 'job-1' }),
    } as unknown as GeoJobLauncherService;
    const controller = new GeoRoutingController(launcher);

    const result = await controller.updateTrafficSpeeds({
      segments: [{ fromOsmNodeId: 1, toOsmNodeId: 2, speedKmh: 18.4 }],
      refresh: true,
    });

    expect(result).toEqual({
      updatedSegments: 1,
      filePath: 'traffic/traffic-overrides.csv',
      jobId: 'job-1',
    });
    await expect(
      readFile(join(dir, 'traffic', 'traffic-overrides.csv'), 'utf8'),
    ).resolves.toBe('1,2,18\n');
  });
});
