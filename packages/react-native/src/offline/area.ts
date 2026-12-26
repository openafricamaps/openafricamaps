import type {
  CoordinateInput,
  LatLng,
  OamMapTheme,
  OfflinePack,
} from '@openafricamaps/sdk';
import { METERS_PER_DEGREE, metersBetween, toLatLng } from '../geo';
import type { OamSuggestion } from '../search';
import type { OfflineDatabase, OfflineDriver, SqlValue } from './driver';
import type { StyleDocument } from './letters';

/** A locality, a street or a place of an offline pack. */
export interface OfflineResult {
  /** Same id as in the API. */
  id: string;
  kind: 'locality' | 'street' | 'place';
  name: string;
  /** Kind of locality, class of street or category of place. */
  category: string | null;
  /** Neighbourhood or administrative area. */
  area: string | null;
  countryCode: string;
  address: string | null;
  phone: string | null;
  /** Raw OpenStreetMap `opening_hours` value. */
  openingHours: string | null;
  point: LatLng;
  /** Null without a position to measure from. */
  distanceMeters: number | null;
}

/** Version of the tables written by `oam offline-pack`. */
const SEARCH_VERSION = 1;

/** Punctuation and spaces, which the search leaves out. */
const NOT_LETTERS =
  /[\s!-/:-@[-`{-\u00a9\u00ab-\u00b1\u00b4\u00b6-\u00b8\u00bb\u00bf\u00d7\u00f7\u2000-\u206f\u3000-\u303f]/g;

/**
 * An area on the device: its map, and the search of its localities, streets
 * and places. Routes are not included.
 */
export class OfflineArea {
  private database: Promise<OfflineDatabase> | null = null;
  private readonly built = new Map<OamMapTheme, string>();

  /** Made by `OfflineMaps`. */
  constructor(
    readonly pack: OfflinePack,
    private readonly driver: OfflineDriver,
    private readonly folder: string,
    private readonly fonts: string,
    private readonly styles: ReadonlyMap<OamMapTheme, StyleDocument>,
  ) {}

  /** Middle of the area, for `OamMap.center`. */
  get center(): LatLng {
    const [west, south, east, north] = this.pack.bbox;
    return { latitude: (south + north) / 2, longitude: (west + east) / 2 };
  }

  /** Whether `remote`, from `offlinePacks()`, is newer than this one. */
  isOlderThan(remote: OfflinePack): boolean {
    return Date.parse(remote.createdAt) > Date.parse(this.pack.createdAt);
  }

  contains(point: CoordinateInput): boolean {
    const { latitude, longitude } = toLatLng(point);
    const [west, south, east, north] = this.pack.bbox;
    return (
      longitude >= west &&
      longitude <= east &&
      latitude >= south &&
      latitude <= north
    );
  }

  /** For `OamMap.mapStyle`. The theme must be one of those downloaded. */
  style(theme: OamMapTheme = 'light'): string {
    const ready = this.built.get(theme);
    if (ready !== undefined) return ready;
    const style = this.styles.get(theme);
    if (!style) throw new Error(`The theme "${theme}" was not downloaded.`);
    const text = JSON.stringify({
      ...style,
      // Built here rather than at download: the folder of an app moves when
      // iOS updates it.
      glyphs: `${fileUrl(this.fonts)}/{fontstack}/{range}.pbf`,
      ...(style.sprite
        ? { sprite: fileUrl(`${this.folder}/sprite-${theme}`) }
        : {}),
      sources: {
        basemap: {
          ...style.sources.basemap,
          url: `pmtiles://${fileUrl(`${this.folder}/map.pmtiles`)}`,
          maxzoom: this.pack.maxzoom,
        },
      },
    });
    this.built.set(theme, text);
    return text;
  }

  /**
   * Localities, streets and places by name. Accents do not matter and the last
   * word may be unfinished. `near` puts the closest first among equals and
   * fills `distanceMeters`.
   */
  async search(
    text: string,
    options: { near?: CoordinateInput | null; limit?: number } = {},
  ): Promise<OfflineResult[]> {
    const words = text
      .split(/\s+/)
      .filter((word) => word.replace(NOT_LETTERS, '') !== '')
      .map((word) => `"${word.replace(/"/g, '""')}"`);
    if (words.length === 0) return [];
    const near = options.near ? toLatLng(options.near) : null;
    const from = near ?? this.center;
    const rows = await this.query(
      `WITH hits AS MATERIALIZED (
  SELECT e.*, f.rank * e.importance AS score,
         (e.lat - ?1) * (e.lat - ?1)
       + (e.lng - ?2) * ?3 * (e.lng - ?2) * ?3 AS d2
    FROM entries_fts AS f
    JOIN entries AS e ON e.id = f.rowid
   WHERE entries_fts MATCH ?4
   ORDER BY score
   LIMIT 200
)
SELECT *, min(d2)
  FROM hits
 GROUP BY CASE kind WHEN 'street' THEN name ELSE id END
 ORDER BY score, d2
 LIMIT ?5`,
      [
        from.latitude,
        from.longitude,
        cosine(from),
        `${words.join(' ')}*`,
        options.limit ?? 20,
      ],
    );
    return rows.map((row) => resultOf(row, near));
  }

  /**
   * Places around a point, closest first. `category` is a slug of
   * `categories()`, e.g. `pharmacie`.
   */
  async nearby(
    point: CoordinateInput,
    options: { category?: string; radiusMeters?: number; limit?: number } = {},
  ): Promise<OfflineResult[]> {
    const from = toLatLng(point);
    const dLat = (options.radiusMeters ?? 2000) / METERS_PER_DEGREE;
    const rows = await this.query(
      `SELECT e.*, (e.lat - ?1) * (e.lat - ?1)
          + (e.lng - ?2) * ?3 * (e.lng - ?2) * ?3 AS d2
  FROM entries_rtree AS r
  JOIN entries AS e ON e.id = r.id
 WHERE r.max_lng >= ?2 - ?5 AND r.min_lng <= ?2 + ?5
   AND r.max_lat >= ?1 - ?4 AND r.min_lat <= ?1 + ?4
   AND e.kind = 'place' AND (?6 IS NULL OR e.category = ?6)
   AND d2 <= ?4 * ?4
 ORDER BY d2
 LIMIT ?7`,
      [
        from.latitude,
        from.longitude,
        cosine(from),
        dLat,
        dLat / cosine(from),
        options.category ?? null,
        options.limit ?? 20,
      ],
    );
    return rows.map((row) => resultOf(row, from));
  }

  /** For `OamSearchField.fallback`. */
  readonly suggest = async (
    text: string,
    near?: CoordinateInput | null,
  ): Promise<OamSuggestion[]> => {
    const results = await this.search(text, { near, limit: 8 });
    return results.map(({ id, name, area, point }) => ({
      id,
      name,
      detail: area,
      point,
    }));
  };

  /** Frees the search database; the next search opens it again. */
  async close(): Promise<void> {
    const open = this.database;
    this.database = null;
    // One that could not be opened has already been reported.
    (await open?.catch(() => null))?.close();
  }

  private async query(sql: string, parameters: SqlValue[]) {
    this.database ??= this.open();
    const opening = this.database;
    let database: OfflineDatabase;
    try {
      database = await opening;
    } catch (error) {
      if (this.database === opening) this.database = null;
      throw error;
    }
    return database.all(sql, parameters);
  }

  private async open(): Promise<OfflineDatabase> {
    const name = 'search.sqlite';
    if (!(await this.driver.exists(`${this.folder}/${name}`))) {
      throw new Error(`The pack "${this.pack.id}" has no search database.`);
    }
    const database = this.driver.openDatabase(this.folder, name);
    const [row] = await database.all('PRAGMA user_version');
    if (row?.user_version !== SEARCH_VERSION) {
      database.close();
      throw new Error('This pack needs a newer version of the SDK.');
    }
    return database;
  }
}

function resultOf(
  row: Record<string, unknown>,
  from: LatLng | null,
): OfflineResult {
  const text = (name: string) => (row[name] as string | null) ?? null;
  const point = {
    latitude: row.lat as number,
    longitude: row.lng as number,
  };
  return {
    id: row.source_id as string,
    kind: row.kind as OfflineResult['kind'],
    name: row.name as string,
    category: text('category'),
    area: text('area'),
    countryCode: row.country as string,
    address: text('address'),
    phone: text('phone'),
    openingHours: text('opening_hours'),
    point,
    distanceMeters: from && metersBetween(from, point),
  };
}

function cosine(point: LatLng): number {
  return Math.cos((point.latitude * Math.PI) / 180);
}

function fileUrl(path: string): string {
  return `file://${path.split('/').map(encodeURIComponent).join('/')}`;
}
