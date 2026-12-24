import type { DatabaseSync } from 'node:sqlite';

/**
 * Writes the search database shipped with an offline pack: one SQLite file a
 * phone opens read-only, with a full-text index on names (FTS5) and an R-Tree
 * for proximity and viewport queries.
 *
 * The schema is a public contract, read directly by mobile clients: it is
 * documented in docs/wiki/09-cartes-tuiles-styles-statiques-et-offline.md.
 * Bump SEARCH_SCHEMA_VERSION on any incompatible change.
 */
export const SEARCH_SCHEMA_VERSION = 1;

export type SearchEntryKind = 'locality' | 'street' | 'place';

export interface SearchEntry {
  kind: SearchEntryKind;
  /** Id of the entity in the public API. */
  sourceId: string;
  name: string;
  /** Other names people use: translations, old names, abbreviations. */
  aliases: string[];
  /** `nameNormalized` of the name and of each alias, in any order. */
  normalizedNames: string[];
  /** Locality kind ("city"), road class ("primary") or category slug. */
  category: string | null;
  /** Primary OSM tag of a place, e.g. "amenity=pharmacy". */
  osmTag: string | null;
  /** Where it is, for display: neighbourhood or administrative area. */
  area: string | null;
  countryCode: string;
  address: string | null;
  phone: string | null;
  openingHours: string | null;
  lat: number;
  lng: number;
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface SearchCounts {
  localities: number;
  streets: number;
  places: number;
}

export interface SearchPackInfo {
  id: string;
  bbox: [number, number, number, number];
  createdAt: string;
}

const COUNT_KEYS = {
  locality: 'localities',
  street: 'streets',
  place: 'places',
} as const satisfies Record<SearchEntryKind, keyof SearchCounts>;

/**
 * Weight of an entry in text search, multiplied with the FTS5 rank. Without it
 * a shop called "Bamako" beats the city, whose translated names lengthen its
 * entry and lower its score.
 */
const LOCALITY_IMPORTANCE: Record<string, number> = {
  city: 5,
  town: 4,
  suburb: 3,
  village: 3,
};
const DEFAULT_LOCALITY_IMPORTANCE = 2;

function importanceOf(entry: SearchEntry): number {
  if (entry.kind !== 'locality') return 1;
  return (
    LOCALITY_IMPORTANCE[entry.category ?? ''] ?? DEFAULT_LOCALITY_IMPORTANCE
  );
}

// The tokenizer folds case and diacritics ("Ségou" = "segou"), for the index
// and for the queries alike: clients never have to normalize anything.
const SCHEMA = `
  CREATE TABLE metadata (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) WITHOUT ROWID;

  CREATE TABLE entries (
    id            INTEGER PRIMARY KEY,
    kind          TEXT NOT NULL,
    importance    INTEGER NOT NULL,
    source_id     TEXT NOT NULL,
    name          TEXT NOT NULL,
    aliases       TEXT,
    search_extra  TEXT,
    category      TEXT,
    osm_tag       TEXT,
    area          TEXT,
    country       TEXT NOT NULL,
    address       TEXT,
    phone         TEXT,
    opening_hours TEXT,
    lat           REAL NOT NULL,
    lng           REAL NOT NULL
  );

  CREATE VIRTUAL TABLE entries_fts USING fts5(
    name, aliases, search_extra,
    content='entries', content_rowid='id',
    tokenize="unicode61 remove_diacritics 2"
  );

  CREATE VIRTUAL TABLE entries_rtree USING rtree(
    id, min_lng, max_lng, min_lat, max_lat
  );
`;

/**
 * Creates the database at `filePath` (which must not exist) from the batches
 * `produce` hands over. Rows go straight to disk, so memory use does not
 * depend on the size of the pack. On failure the file is left incomplete: the
 * caller owns it and deletes it.
 */
export async function writeSearchDatabase(
  filePath: string,
  pack: SearchPackInfo,
  produce: (add: (batch: SearchEntry[]) => void) => Promise<void>,
): Promise<SearchCounts> {
  const db = openDatabase(filePath);
  try {
    // A private file, thrown away on failure: no need for crash safety.
    db.exec('PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;');
    db.exec('BEGIN');
    db.exec(SCHEMA);

    const counts: SearchCounts = { localities: 0, streets: 0, places: 0 };
    const insertEntry = db.prepare(`
      INSERT INTO entries (kind, importance, source_id, name, aliases, search_extra,
        category, osm_tag, area, country, address, phone, opening_hours, lat, lng)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insertBounds = db.prepare(
      'INSERT INTO entries_rtree VALUES (?, ?, ?, ?, ?)',
    );
    await produce((batch) => {
      for (const e of batch) {
        const { lastInsertRowid } = insertEntry.run(
          e.kind,
          importanceOf(e),
          e.sourceId,
          e.name,
          lines(e.aliases),
          lines(spellingsTheTokenizerMisses(e)),
          e.category,
          e.osmTag,
          e.area,
          e.countryCode,
          e.address,
          e.phone,
          e.openingHours,
          e.lat,
          e.lng,
        );
        insertBounds.run(lastInsertRowid, e.west, e.east, e.south, e.north);
        counts[COUNT_KEYS[e.kind]]++;
      }
    });

    db.exec(`
      INSERT INTO entries_fts(entries_fts) VALUES ('rebuild');
      INSERT INTO entries_fts(entries_fts) VALUES ('optimize');
      INSERT INTO entries_fts(entries_fts, rank)
        VALUES ('rank', 'bm25(10.0, 6.0, 4.0)');
    `);
    writeMetadata(db, pack, counts);
    db.exec(`PRAGMA user_version = ${SEARCH_SCHEMA_VERSION}`);
    db.exec('COMMIT');
    return counts;
  } finally {
    db.close();
  }
}

/**
 * `node:sqlite` is loaded on first use, not at import time: the API loads this
 * module too (through GeoOpsModule) and never writes a pack.
 */
function openDatabase(filePath: string): DatabaseSync {
  // Undefined on a Node version that does not have the module yet.
  const sqlite = process.getBuiltinModule('node:sqlite') as
    typeof import('node:sqlite') | undefined;
  if (!sqlite) {
    throw new Error(
      `Offline search databases need Node 22.13 or later (running ${process.version}).`,
    );
  }
  return new sqlite.DatabaseSync(filePath);
}

function writeMetadata(
  db: DatabaseSync,
  pack: SearchPackInfo,
  counts: SearchCounts,
): void {
  const insert = db.prepare('INSERT INTO metadata VALUES (?, ?)');
  const values: Record<string, string> = {
    schema_version: String(SEARCH_SCHEMA_VERSION),
    pack_id: pack.id,
    bbox: pack.bbox.join(','),
    created_at: pack.createdAt,
    attribution: '© OpenStreetMap contributors (ODbL)',
    localities: String(counts.localities),
    streets: String(counts.streets),
    places: String(counts.places),
  };
  for (const [key, value] of Object.entries(values)) insert.run(key, value);
}

function lines(values: string[]): string | null {
  return values.length > 0 ? values.join('\n') : null;
}

/**
 * PostgreSQL's `unaccent` rewrites letters that are not accented letters for
 * Unicode, so the tokenizer keeps them: "ɛ" → "e", "ŋ" → "n", "œ" → "oe".
 * Those spellings are indexed as well, and only those: for most names the
 * tokenizer already gives the same words, and a copy would double the index.
 */
function spellingsTheTokenizerMisses(entry: SearchEntry): string[] {
  const known = new Set([entry.name, ...entry.aliases].map(tokenized));
  return [...new Set(entry.normalizedNames)].filter(
    (name) => !known.has(tokenized(name)),
  );
}

/** What the FTS5 tokenizer sees: lowercase words without diacritics. */
function tokenized(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
