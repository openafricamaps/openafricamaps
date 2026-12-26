import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  SEARCH_SCHEMA_VERSION,
  writeSearchDatabase,
  type SearchEntry,
} from './search-database';

const PACK = {
  id: 'bamako',
  bbox: [-8.12, 12.52, -7.88, 12.72] as [number, number, number, number],
  createdAt: '2026-12-24T00:00:00.000Z',
};

/** The queries documented for mobile clients (docs/wiki/Cartes-et-hors-ligne.md). */
const TEXT_SEARCH = `
  WITH hits AS MATERIALIZED (
    SELECT e.*, f.rank * e.importance AS score,
           (e.lat - :lat) * (e.lat - :lat)
         + (e.lng - :lng) * :cos * (e.lng - :lng) * :cos AS d2
      FROM entries_fts AS f
      JOIN entries AS e ON e.id = f.rowid
     WHERE entries_fts MATCH :query
     ORDER BY score
     LIMIT 200
  )
  SELECT source_id, min(d2) AS d2
    FROM hits
   GROUP BY CASE kind WHEN 'street' THEN name ELSE id END
   ORDER BY score, d2
   LIMIT 20`;

const NEAREST = `
  SELECT e.source_id,
         (e.lat - :lat) * (e.lat - :lat)
       + (e.lng - :lng) * :cos * (e.lng - :lng) * :cos AS d2
    FROM entries_rtree AS r
    JOIN entries AS e ON e.id = r.id
   WHERE r.max_lng >= :lng - :dlng AND r.min_lng <= :lng + :dlng
     AND r.max_lat >= :lat - :dlat AND r.min_lat <= :lat + :dlat
     AND e.kind = 'place'
   ORDER BY d2
   LIMIT 20`;

const HERE = { lat: 12.6392, lng: -8.0028, cos: 0.9758 };

function entry(
  overrides: Partial<SearchEntry> & Pick<SearchEntry, 'sourceId' | 'name'>,
): SearchEntry {
  const lat = overrides.lat ?? HERE.lat;
  const lng = overrides.lng ?? HERE.lng;
  return {
    kind: 'place',
    aliases: [],
    normalizedNames: [overrides.name.toLowerCase()],
    category: null,
    osmTag: null,
    area: null,
    countryCode: 'ML',
    address: null,
    phone: null,
    openingHours: null,
    lat,
    lng,
    west: lng,
    south: lat,
    east: lng,
    north: lat,
    ...overrides,
  };
}

describe('writeSearchDatabase', () => {
  let dir: string;
  let file: string;
  let db: DatabaseSync | undefined;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'oam-search-'));
    file = join(dir, 'pack.search.sqlite');
  });

  afterEach(() => {
    db?.close();
    db = undefined;
    rmSync(dir, { recursive: true, force: true });
  });

  async function build(...batches: SearchEntry[][]) {
    const counts = await writeSearchDatabase(file, PACK, async (add) => {
      for (const batch of batches) {
        add(batch);
        await Promise.resolve();
      }
    });
    db = new DatabaseSync(file, { readOnly: true });
    return { db, counts };
  }

  const search = (query: string) =>
    db!
      .prepare(TEXT_SEARCH)
      .all({ query, ...HERE })
      .map((row) => row.source_id);

  it('finds names whatever the accents and case, on either side', async () => {
    await build([
      entry({
        sourceId: 'segou',
        name: 'Ségou',
        kind: 'locality',
        normalizedNames: ['segou'],
      }),
      entry({ sourceId: 'hopital', name: 'Hopital Gabriel Touré' }),
    ]);
    for (const query of ['segou', 'SÉGOU', 'seg*', '"Se\u0301gou"']) {
      expect(search(query)).toEqual(['segou']);
    }
    expect(search('"hôpital" "tour"*')).toEqual(['hopital']);
  });

  it('indexes the spellings only PostgreSQL derives, and no redundant copy', async () => {
    const { db } = await build([
      entry({
        sourceId: 'bele',
        name: 'Bɛlɛdugu',
        normalizedNames: ['beledugu'],
      }),
      entry({
        sourceId: 'segou',
        name: "Ségou-N'Tomo",
        normalizedNames: ["segou-n'tomo"],
      }),
    ]);
    expect(search('beledugu')).toEqual(['bele']);
    expect(search('Bɛlɛdugu')).toEqual(['bele']);
    expect(
      db.prepare('SELECT search_extra FROM entries ORDER BY id').all(),
    ).toEqual([{ search_extra: 'beledugu' }, { search_extra: null }]);
  });

  it('finds a locality by its aliases, in any script', async () => {
    await build([
      entry({
        sourceId: 'bamako',
        name: 'Bamako',
        kind: 'locality',
        category: 'city',
        aliases: ['باماكو', 'Bamaco'],
        normalizedNames: ['bamako', 'باماكو', 'bamaco'],
      }),
    ]);
    expect(search('باماكو')).toEqual(['bamako']);
    expect(search('bamaco')).toEqual(['bamako']);
  });

  it('ranks a city above the places named after it', async () => {
    await build([
      entry({ sourceId: 'hotel', name: 'Bamako' }),
      entry({
        sourceId: 'city',
        name: 'Bamako',
        kind: 'locality',
        category: 'city',
        aliases: ['باماكو', 'Bamaco', 'Bamakɔ'],
        normalizedNames: ['bamako'],
      }),
      entry({ sourceId: 'other', name: 'Kayes' }),
      entry({ sourceId: 'another', name: 'Sikasso' }),
      entry({ sourceId: 'yet-another', name: 'Koulikoro' }),
    ]);
    expect(search('bamako*')).toEqual(['city', 'hotel']);
  });

  it('returns a street once, at its closest segment', async () => {
    const street = { kind: 'street' as const, name: 'Rue 14' };
    await build([
      entry({ ...street, sourceId: 'far', lat: 12.7 }),
      entry({ ...street, sourceId: 'close', lat: 12.64 }),
    ]);
    expect(search('"rue 14"')).toEqual(['close']);
  });

  it('answers proximity and viewport queries from the R-Tree', async () => {
    const { db } = await build(
      [
        entry({ sourceId: 'far', name: 'C', lat: 12.71, lng: -7.89 }),
        entry({ sourceId: 'second', name: 'B', lat: 12.645 }),
      ],
      [
        entry({ sourceId: 'first', name: 'A', lat: 12.6393 }),
        entry({
          sourceId: 'road',
          name: 'RN6',
          kind: 'street',
          west: -8.05,
          south: 12.6,
          east: -7.95,
          north: 12.65,
        }),
      ],
    );
    const nearest = db
      .prepare(NEAREST)
      .all({ ...HERE, dlat: 0.01, dlng: 0.01 })
      .map((row) => row.source_id);
    expect(nearest).toEqual(['first', 'second']);

    // A street is found through its extent, not only its label point.
    const inView = db
      .prepare(
        `SELECT e.source_id FROM entries_rtree r JOIN entries e ON e.id = r.id
          WHERE r.max_lng >= -7.96 AND r.min_lng <= -7.955
            AND r.max_lat >= 12.61 AND r.min_lat <= 12.62`,
      )
      .all();
    expect(inView).toEqual([{ source_id: 'road' }]);
  });

  it('describes the pack in its metadata', async () => {
    const { db, counts } = await build([
      entry({ sourceId: 'l', name: 'L', kind: 'locality' }),
      entry({ sourceId: 's', name: 'S', kind: 'street' }),
      entry({ sourceId: 'p1', name: 'P' }),
      entry({ sourceId: 'p2', name: 'P' }),
    ]);
    expect(counts).toEqual({ localities: 1, streets: 1, places: 2 });
    expect(db.prepare('PRAGMA user_version').get()).toEqual({
      user_version: SEARCH_SCHEMA_VERSION,
    });
    const metadata = Object.fromEntries(
      db
        .prepare('SELECT key, value FROM metadata')
        .all()
        .map((row) => [String(row.key), row.value] as const),
    );
    expect(metadata).toMatchObject({
      pack_id: 'bamako',
      bbox: '-8.12,12.52,-7.88,12.72',
      places: '2',
    });
  });

  it('writes a valid, empty database for an area without data', async () => {
    const { db, counts } = await build();
    expect(counts).toEqual({ localities: 0, streets: 0, places: 0 });
    expect(search('bamako*')).toEqual([]);
    expect(db.prepare(NEAREST).all({ ...HERE, dlat: 1, dlng: 1 })).toEqual([]);
    expect(db.prepare('PRAGMA integrity_check').get()).toEqual({
      integrity_check: 'ok',
    });
  });

  it('passes on the error of the data source and releases the file', async () => {
    await expect(
      writeSearchDatabase(file, PACK, () =>
        Promise.reject(new Error('connection lost')),
      ),
    ).rejects.toThrow('connection lost');
    // Windows refuses to delete a file that is still open.
    rmSync(file);
  });
});
