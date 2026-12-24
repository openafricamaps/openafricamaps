import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { gzipSync } from 'zlib';
import type { OsmiumFeature } from '../../sync/pbf/features';
import {
  buildingSourceOf,
  overtureBuilding,
  readBuildings,
  type BuildingRecord,
} from './building-records';

const HEADER =
  'latitude,longitude,area_in_meters,confidence,geometry,full_plus_code';
const SQUARE = '(-8 12.6, -7.9998 12.6, -7.9998 12.6002, -8 12.6002, -8 12.6)';
const google = (geometry: string, code = '7C4HJXQW+MV22') =>
  `12.6001,-7.9999,480.5,0.81,"${geometry}",${code}`;

describe('building files', () => {
  let dir: string;
  beforeEach(async () => (dir = await mkdtemp(join(tmpdir(), 'oam-bld-'))));
  afterEach(() => rm(dir, { recursive: true, force: true }));

  const read = async (name: string, content: string | Buffer) => {
    const path = join(dir, name);
    await writeFile(path, content);
    const found: Array<BuildingRecord | null> = [];
    for await (const b of readBuildings(path, buildingSourceOf(path))) {
      found.push(b);
    }
    return found;
  };

  it('reads a gzipped Google Open Buildings file', async () => {
    const csv = [HEADER, google(`POLYGON(${SQUARE})`), ''].join('\r\n');
    const [building, ...rest] = await read(
      '045_buildings.csv.gz',
      gzipSync(csv),
    );
    expect(rest).toEqual([]);
    expect(building).toMatchObject({
      id: 'gob:7C4HJXQW+MV22',
      confidence: 0.81,
      wkt: 'MULTIPOLYGON(((-8 12.6, -7.9998 12.6, -7.9998 12.6002, -8 12.6002, -8 12.6)))',
    });
    expect(building!.longitude).toBeCloseTo(-7.9999, 6);
    expect(building!.latitude).toBeCloseTo(12.6001, 6);
  });

  it('keeps every part of a MULTIPOLYGON', async () => {
    const other = SQUARE.replace(/12\.6/g, '12.7');
    const [building] = await read(
      'b.csv',
      [HEADER, google(`MULTIPOLYGON((${SQUARE}),(${other}))`)].join('\n'),
    );
    expect(building!.wkt.match(/12\.7 *,/g)).not.toBeNull();
  });

  it.each([
    ['an open ring', 'POLYGON((-8 12.6, -7.9 12.6, -7.9 12.7, -8 12.7))'],
    ['too few points', 'POLYGON((-8 12.6, -7.9 12.6, -8 12.6))'],
    ['another geometry', 'POINT(-8 12.6)'],
    ['impossible degrees', 'POLYGON((200 0, 201 0, 201 1, 200 0))'],
    ['cut text', 'POLYGON((-8 12.6, -7.9'],
  ])('sets aside a row with %s and reads on', async (_, geometry) => {
    const rows = [HEADER, google(geometry), google(`POLYGON(${SQUARE})`)];
    const [bad, good] = await read('b.csv', rows.join('\n'));
    expect(bad).toBeNull();
    expect(good).not.toBeNull();
  });

  it('refuses the Google "points" files, which have no footprint', async () => {
    await expect(
      read(
        'points.csv',
        'latitude,longitude,confidence,full_plus_code\n1,2,3,4',
      ),
    ).rejects.toThrow(/geometry/);
  });

  it('fails on a truncated download rather than importing half of it', async () => {
    const whole = gzipSync(
      [HEADER, ...Array<string>(2000).fill(google(`POLYGON(${SQUARE})`))].join(
        '\n',
      ),
    );
    await expect(
      read('b.csv.gz', whole.subarray(0, whole.length - 20)),
    ).rejects.toThrow();
  });

  it('reads Overture features, as a sequence or a collection', async () => {
    const feature = JSON.stringify({
      type: 'Feature',
      id: '08b5',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-8, 12.6],
            [-7.9, 12.6],
            [-7.9, 12.7],
            [-8, 12.6],
          ],
        ],
      },
      properties: { sources: [{ dataset: 'Google', confidence: 0.7 }] },
    });
    const expected: unknown = expect.objectContaining({
      id: 'ovb:08b5',
      confidence: 0.7,
    });
    expect(await read('b.geojsonseq', `${feature}\n${feature}\n`)).toEqual([
      expected,
      expected,
    ]);
    expect(
      await read(
        'b.geojson',
        `{"type":"FeatureCollection","features":[\n${feature},\n${feature}\n]}\n`,
      ),
    ).toEqual([expected, expected]);
  });

  it('refuses a file type it does not know', () => {
    expect(() => buildingSourceOf('buildings.parquet')).toThrow(/Unsupported/);
  });
});

describe('overtureBuilding', () => {
  it('ignores a feature without id or polygon', () => {
    const point = { type: 'Point' as const, coordinates: [-8, 12.6] };
    const feature = (over: Partial<OsmiumFeature>): OsmiumFeature => ({
      type: 'Feature',
      geometry: point,
      properties: {},
      ...over,
    });
    expect(overtureBuilding(feature({ id: 'x' }))).toBeNull();
    expect(overtureBuilding(feature({ geometry: null, id: 'x' }))).toBeNull();
    expect(overtureBuilding(feature({}))).toBeNull();
  });
});
