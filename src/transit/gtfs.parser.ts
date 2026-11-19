import { readZip } from '../geo-ops/boundaries/zip-reader';

export interface GtfsAgency {
  agencyId?: string;
  name: string;
  url?: string;
  timezone?: string;
}

export interface GtfsStop {
  stopId: string;
  stopCode?: string;
  name: string;
  latitude: number;
  longitude: number;
}

export interface GtfsRoute {
  routeId: string;
  shortName?: string;
  longName: string;
  routeType: number;
  color?: string;
  textColor?: string;
}

export interface GtfsTrip {
  tripId: string;
  routeId: string;
  serviceId: string;
  headsign?: string;
  directionId?: number;
}

export interface GtfsStopTime {
  tripId: string;
  stopId: string;
  stopSequence: number;
  arrivalSeconds: number;
  departureSeconds: number;
}

export interface ParsedGtfsFeed {
  agencyName?: string;
  stops: GtfsStop[];
  routes: GtfsRoute[];
  trips: GtfsTrip[];
  stopTimes: GtfsStopTime[];
}

/**
 * RFC-4180 CSV parser supporting UTF-8 BOM, CRLF/LF, quoted commas and `""` escapes.
 */
export function parseCsv(raw: string): Record<string, string>[] {
  const text = raw.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const records: Record<string, string>[] = [];
  for (let r = 1; r < rows.length; r++) {
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      record[key] = rows[r][c] ?? '';
    }
    records.push(record);
  }
  return records;
}

/** Parses GTFS time `HH:MM:SS` (supports hours >= 24 for post-midnight trips). */
export function parseGtfsTimeSeconds(raw: string | undefined): number | null {
  if (!raw) return null;
  const match = /^(\d{1,3}):([0-5]\d):([0-5]\d)$/.exec(raw.trim());
  if (!match) return null;
  const h = Number.parseInt(match[1], 10);
  const m = Number.parseInt(match[2], 10);
  const s = Number.parseInt(match[3], 10);
  return h * 3600 + m * 60 + s;
}

export function formatGtfsTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = String(Math.floor(safe / 3600)).padStart(2, '0');
  const m = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function parseGtfsArchive(zipBuffer: Buffer): ParsedGtfsFeed {
  const entries = readZip(zipBuffer);
  const byBasename = new Map<string, string>();
  for (const entry of entries) {
    const base = entry.name.split('/').pop()?.toLowerCase();
    if (base) byBasename.set(base, entry.data.toString('utf8'));
  }

  for (const required of [
    'stops.txt',
    'routes.txt',
    'trips.txt',
    'stop_times.txt',
  ]) {
    if (!byBasename.has(required)) {
      throw new Error(`Invalid GTFS archive: missing ${required}.`);
    }
  }

  const agencyRows = parseCsv(byBasename.get('agency.txt') ?? '');
  const agencyName = agencyRows[0]?.agency_name || undefined;

  const stops: GtfsStop[] = [];
  for (const r of parseCsv(byBasename.get('stops.txt') ?? '')) {
    const lat = Number.parseFloat(r.stop_lat ?? '');
    const lon = Number.parseFloat(r.stop_lon ?? '');
    if (!r.stop_id || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    stops.push({
      stopId: r.stop_id,
      ...(r.stop_code ? { stopCode: r.stop_code } : {}),
      name: r.stop_name || r.stop_id,
      latitude: lat,
      longitude: lon,
    });
  }

  const routes: GtfsRoute[] = [];
  for (const r of parseCsv(byBasename.get('routes.txt') ?? '')) {
    if (!r.route_id) continue;
    const parsedType = Number.parseInt(r.route_type ?? '3', 10);
    routes.push({
      routeId: r.route_id,
      ...(r.route_short_name ? { shortName: r.route_short_name } : {}),
      longName: r.route_long_name || r.route_short_name || r.route_id,
      routeType: Number.isFinite(parsedType) ? parsedType : 3,
      ...(r.route_color ? { color: r.route_color } : {}),
      ...(r.route_text_color ? { textColor: r.route_text_color } : {}),
    });
  }

  const trips: GtfsTrip[] = [];
  for (const r of parseCsv(byBasename.get('trips.txt') ?? '')) {
    if (!r.trip_id || !r.route_id) continue;
    const dir =
      r.direction_id !== undefined && r.direction_id !== ''
        ? Number.parseInt(r.direction_id, 10)
        : undefined;
    trips.push({
      tripId: r.trip_id,
      routeId: r.route_id,
      serviceId: r.service_id || 'default',
      ...(r.trip_headsign ? { headsign: r.trip_headsign } : {}),
      ...(dir !== undefined && Number.isFinite(dir)
        ? { directionId: dir }
        : {}),
    });
  }

  const stopTimes: GtfsStopTime[] = [];
  for (const r of parseCsv(byBasename.get('stop_times.txt') ?? '')) {
    if (!r.trip_id || !r.stop_id) continue;
    const seq = Number.parseInt(r.stop_sequence ?? '', 10);
    if (!Number.isFinite(seq)) continue;
    const arr = parseGtfsTimeSeconds(r.arrival_time);
    const dep = parseGtfsTimeSeconds(r.departure_time);
    const arrivalSeconds = arr ?? dep;
    const departureSeconds = dep ?? arr;
    if (arrivalSeconds === null || departureSeconds === null) continue;
    stopTimes.push({
      tripId: r.trip_id,
      stopId: r.stop_id,
      stopSequence: seq,
      arrivalSeconds,
      departureSeconds,
    });
  }

  return { agencyName, stops, routes, trips, stopTimes };
}
