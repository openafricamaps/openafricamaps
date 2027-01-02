import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaService } from '../../prisma/prisma.service';
import { drivingSideOf } from './driving-side';

describe('Side of the road of the imported countries', () => {
  const area = '{"type":"Polygon","coordinates":[]}';
  const $queryRaw = jest.fn().mockResolvedValue([{ geometry: area }]);
  const of = (codes: string[]) =>
    drivingSideOf({ $queryRaw } as unknown as PrismaService, codes);
  const before = process.env.OAM_DATA_DIR;
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'oam-side-'));
    process.env.OAM_DATA_DIR = root;
  });
  afterAll(() => {
    if (before === undefined) delete process.env.OAM_DATA_DIR;
    else process.env.OAM_DATA_DIR = before;
    rmSync(root, { recursive: true, force: true });
  });

  it('needs no area when all of them drive on the same side', async () => {
    const none = { allLeft: false, leftArea: null };
    await expect(of([])).resolves.toEqual(none);
    await expect(of(['ML', 'SN'])).resolves.toEqual(none);
    await expect(of(['KE', 'TZ'])).resolves.toEqual({ ...none, allLeft: true });
    expect($queryRaw).not.toHaveBeenCalled();
  });

  it('writes where people drive on the left when they do not', async () => {
    const side = await of(['KE', 'ML']);
    expect(side).toEqual({
      allLeft: false,
      leftArea: 'tmp/left-hand-driving.geojson',
    });
    const file = JSON.parse(
      readFileSync(join(root, side.leftArea!), 'utf8'),
    ) as { features: unknown[] };
    expect(file.features).toEqual([
      {
        type: 'Feature',
        properties: { driving_side: 'left' },
        geometry: JSON.parse(area) as unknown,
      },
    ]);
  });
});
