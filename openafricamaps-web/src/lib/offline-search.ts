import type { LatLng } from './geo';

export interface OfflineEntry {
  id: number;
  kind: 'locality' | 'street' | 'place';
  source_id: string;
  name: string;
  area: string | null;
  category: string | null;
  address: string | null;
  phone: string | null;
  opening_hours: string | null;
  lat: number;
  lng: number;
}

export interface OfflineSearch {
  search(text: string, near: LatLng, limit?: number): OfflineEntry[];
  nearby(near: LatLng, options?: { category?: string; kind?: OfflineEntry['kind']; radiusMeters?: number; limit?: number }): OfflineEntry[];
  close(): void;
}

const COLUMNS = 'e.id, e.kind, e.source_id, e.name, e.area, e.category, e.address, e.phone, e.opening_hours, e.lat, e.lng';
const DISTANCE = '(e.lat - $lat) * (e.lat - $lat) + (e.lng - $lng) * $cos * (e.lng - $lng) * $cos';

/** "Pharmacie du pt" becomes `"Pharmacie" "du" "pt"*`: the last word may be unfinished. */
export function matchQuery(text: string): string | null {
  const words = text.match(/[\p{L}\p{N}]+/gu);
  return words ? `${words.map((word) => `"${word}"`).join(' ')}*` : null;
}

/** Opens the search database of a downloaded map, entirely in memory. */
export async function openOfflineSearch(file: ArrayBuffer): Promise<OfflineSearch> {
  const { default: init } = await import('@sqlite.org/sqlite-wasm');
  const sqlite = await init();
  const db = new sqlite.oo1.DB();
  const pointer = sqlite.wasm.allocFromTypedArray(file);
  const { SQLITE_DESERIALIZE_FREEONCLOSE, SQLITE_DESERIALIZE_READONLY } = sqlite.capi;
  db.checkRc(
    sqlite.capi.sqlite3_deserialize(
      db.pointer!, 'main', pointer, file.byteLength, file.byteLength,
      SQLITE_DESERIALIZE_FREEONCLOSE | SQLITE_DESERIALIZE_READONLY,
    ),
  );
  const select = (sql: string, bind: Record<string, string | number>) =>
    db.exec({ sql, bind, rowMode: 'object', returnValue: 'resultRows' }) as unknown as OfflineEntry[];
  const position = (near: LatLng) => ({
    $lat: near.latitude,
    $lng: near.longitude,
    $cos: Math.cos((near.latitude * Math.PI) / 180),
  });

  return {
    search(text, near, limit = 10) {
      const query = matchQuery(text);
      if (!query) return [];
      return select(
        `WITH hits AS MATERIALIZED (
           SELECT ${COLUMNS}, f.rank * e.importance AS score, ${DISTANCE} AS d2
             FROM entries_fts AS f JOIN entries AS e ON e.id = f.rowid
            WHERE entries_fts MATCH $query ORDER BY score LIMIT 200)
         SELECT *, min(d2) FROM hits
          GROUP BY CASE kind WHEN 'street' THEN name ELSE id END
          ORDER BY score, d2 LIMIT $limit`,
        { ...position(near), $query: query, $limit: limit },
      );
    },
    nearby(near, { category, kind = 'place', radiusMeters = 2000, limit = 30 } = {}) {
      const at = position(near);
      const degrees = radiusMeters / 111_195;
      return select(
        `SELECT ${COLUMNS}, ${DISTANCE} AS d2
           FROM entries_rtree AS r JOIN entries AS e ON e.id = r.id
          WHERE r.max_lng >= $lng - $dlng AND r.min_lng <= $lng + $dlng
            AND r.max_lat >= $lat - $dlat AND r.min_lat <= $lat + $dlat
            AND e.kind = $kind ${category ? 'AND e.category = $category' : ''}
          ORDER BY d2 LIMIT $limit`,
        {
          ...at, $dlat: degrees, $dlng: degrees / at.$cos, $kind: kind, $limit: limit,
          ...(category ? { $category: category } : {}),
        },
      );
    },
    close: () => db.close(),
  };
}
