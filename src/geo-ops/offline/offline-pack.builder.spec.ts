import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaService } from '../../prisma/prisma.service';
import { runTool, type ToolCommand } from '../../tools/tool-runner';
import {
  OfflinePackBuilder,
  type OfflinePackMeta,
} from './offline-pack.builder';
import { readSearchEntries } from './search-entries.query';

jest.mock('../../tools/tool-runner');
jest.mock('./search-entries.query');

const BUILD = {
  id: 'bamako',
  bbox: [-8.12, 12.52, -7.88, 12.72] as [number, number, number, number],
  countryCode: 'ml',
};

describe('OfflinePackBuilder', () => {
  const savedDataDir = process.env.OAM_DATA_DIR;
  let root: string;
  const offline = (...parts: string[]) => join(root, 'offline', ...parts);

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'oam-pack-'));
    process.env.OAM_DATA_DIR = root;
    mkdirSync(join(root, 'tiles'));
    writeFileSync(join(root, 'tiles', 'current'), 'v1\n');
    // Stands for `pmtiles extract <input> <output>`.
    jest.mocked(runTool).mockImplementation((command: ToolCommand) => {
      const args = command.args({ data: (path: string) => path } as never);
      writeFileSync(join(root, args[2]), 'tiles');
      return Promise.resolve();
    });
    jest.mocked(readSearchEntries).mockResolvedValue(undefined);
  });

  afterEach(() => {
    if (savedDataDir === undefined) delete process.env.OAM_DATA_DIR;
    else process.env.OAM_DATA_DIR = savedDataDir;
    rmSync(root, { recursive: true, force: true });
  });

  const builder = () => new OfflinePackBuilder({} as PrismaService);

  it('publishes the map, the search database and their fingerprints', async () => {
    const meta = await builder().build(BUILD);

    expect(readdirSync(offline()).sort()).toEqual([
      'bamako.meta.json',
      'bamako.pmtiles',
      'bamako.search.sqlite',
    ]);
    const search = readFileSync(offline('bamako.search.sqlite'));
    expect(meta).toMatchObject({
      fileName: 'bamako.pmtiles',
      sizeBytes: 5,
      countryCode: 'ML',
      search: {
        fileName: 'bamako.search.sqlite',
        sizeBytes: search.length,
        sha256: createHash('sha256').update(search).digest('hex'),
        schemaVersion: 1,
        counts: { localities: 0, streets: 0, places: 0 },
      },
    });
    expect(
      JSON.parse(
        readFileSync(offline('bamako.meta.json'), 'utf8'),
      ) as OfflinePackMeta,
    ).toEqual(meta);
  });

  it('keeps the published pack and leaves nothing behind when a step fails', async () => {
    await builder().build(BUILD);
    const before = readFileSync(offline('bamako.meta.json'), 'utf8');

    jest
      .mocked(readSearchEntries)
      .mockRejectedValue(new Error('database unreachable'));
    await expect(builder().build(BUILD)).rejects.toThrow(
      'database unreachable',
    );
    await expect(builder().build({ ...BUILD, id: 'kati' })).rejects.toThrow(
      'database unreachable',
    );

    expect(readFileSync(offline('bamako.meta.json'), 'utf8')).toBe(before);
    expect(readdirSync(offline())).toHaveLength(3);
  });
});
