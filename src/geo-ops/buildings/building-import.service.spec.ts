import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import type { PrismaService } from '../../prisma/prisma.service';
import { BuildingImportService } from './building-import.service';

const building = (id: string, lng: number) =>
  JSON.stringify({
    type: 'Feature',
    id,
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [lng, 12],
          [lng + 0.01, 12],
          [lng, 12.01],
          [lng, 12],
        ],
      ],
    },
    properties: {},
  });

describe('BuildingImportService', () => {
  const statements: string[] = [];
  let otherSource: string | null;
  let dir: string;

  /** Answers each statement by what it does, and records it. */
  const run = (sql: TemplateStringsArray): string => {
    const text = sql.join('?').trim();
    statements.push(text);
    return text;
  };
  const prisma = {
    $queryRaw: jest.fn((sql: TemplateStringsArray) => {
      const text = run(sql);
      if (text.includes('ST_XMin')) {
        return Promise.resolve([
          { id: 'c1', west: -12, south: 10, east: 4, north: 25 },
        ]);
      }
      if (text.startsWith('SELECT source')) {
        return Promise.resolve(otherSource ? [{ source: otherSource }] : []);
      }
      return Promise.resolve([]);
    }),
    $executeRaw: jest.fn((sql: TemplateStringsArray) =>
      Promise.resolve(run(sql).startsWith('DELETE') ? 5 : 1),
    ),
  } as unknown as PrismaService;
  const service = new BuildingImportService(prisma);
  const did = (verb: string) => statements.some((s) => s.startsWith(verb));

  beforeEach(async () => {
    statements.length = 0;
    otherSource = null;
    dir = await mkdtemp(join(tmpdir(), 'oam-imp-'));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  const file = async (...lines: string[]) => {
    const path = join(dir, 'b.geojsonseq');
    await writeFile(path, lines.join('\n'));
    return path;
  };

  it('adds to earlier files unless asked to replace them', async () => {
    const path = await file(building('a', -8), building('far', 30), 'broken');
    const added = await service.importFile('ml', path);
    expect(added).toMatchObject({ written: 1, outside: 1, removed: 0 });
    expect(did('DELETE')).toBe(false);

    const replaced = await service.importFile('ml', path, { replace: true });
    expect(replaced.removed).toBe(5);
  });

  it('counts a repeated id once, not as outside the country', async () => {
    const path = await file(building('a', -8), building('a', -8));
    const result = await service.importFile('ml', path);
    expect(result.outside).toBe(0);
  });

  it('deletes nothing when the file holds no building of the country', async () => {
    const path = await file(building('far', 30));
    await expect(
      service.importFile('ml', path, { replace: true }),
    ).rejects.toThrow(/Nothing was changed/);
    expect(did('DELETE')).toBe(false);
  });

  it('refuses to mix two sources, which overlap', async () => {
    otherSource = 'GOOGLE';
    const path = await file(building('a', -8));
    await expect(service.importFile('ml', path)).rejects.toThrow(/--replace/);
    expect(did('INSERT')).toBe(false);
  });
});
