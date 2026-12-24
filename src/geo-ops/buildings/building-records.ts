import { readFeatures, type OsmiumFeature } from '../../sync/pbf/features';
import { multiPolygonWkt } from '../../sync/geometry-wkt';
import { readLines } from '../../sync/read-lines';

export type BuildingSource = 'GOOGLE' | 'OVERTURE';

/** A building ready to be written, whatever file it comes from. */
export interface BuildingRecord {
  /** Stable across files and runs: "gob:<Plus Code>" or "ovb:<GERS id>". */
  id: string;
  /** Always a MULTIPOLYGON, with closed rings of finite degrees. */
  wkt: string;
  /** Middle of the footprint: enough to find its country and locality. */
  longitude: number;
  latitude: number;
  /** 0 to 1, how sure the detection model is; null when not published. */
  confidence: number | null;
}

type Ring = [number, number][];

/** The dataset is known from the file type each publisher uses. */
export function buildingSourceOf(path: string): BuildingSource {
  const name = path.toLowerCase().replace(/\.gz$/, '');
  if (name.endsWith('.csv')) return 'GOOGLE';
  if (/\.(geojson|geojsonseq|geojsonl|json|ndjson)$/.test(name)) {
    return 'OVERTURE';
  }
  throw new Error(
    `Unsupported file "${path}": expected Google Open Buildings (.csv, .csv.gz) or Overture Buildings (.geojson, .geojsonseq, optionally .gz).`,
  );
}

/** Every line of the file; null for one that holds no usable building. */
export async function* readBuildings(
  path: string,
  source: BuildingSource,
): AsyncGenerator<BuildingRecord | null> {
  if (source === 'OVERTURE') {
    for await (const feature of readFeatures(path)) {
      yield overtureBuilding(feature);
    }
    return;
  }

  let columns: GoogleColumns | null = null;
  for await (const line of readLines(path)) {
    if (!line.trim()) continue;
    if (columns) yield googleBuilding(splitCsv(line), columns);
    else columns = googleColumns(splitCsv(line));
  }
}

export function overtureBuilding(
  feature: OsmiumFeature,
): BuildingRecord | null {
  const properties = (feature?.properties ?? {}) as Record<string, unknown>;
  const id = feature?.id ?? properties.id;
  const { type, coordinates } = feature?.geometry ?? {};
  if (typeof id !== 'string' || !id) return null;

  // The conversion tools write nested properties as objects or as JSON text.
  let sources = properties.sources;
  if (typeof sources === 'string') {
    try {
      sources = JSON.parse(sources);
    } catch {
      sources = null;
    }
  }
  const first = Array.isArray(sources)
    ? (sources[0] as { confidence?: unknown } | null)
    : null;

  return buildingRecord(
    `ovb:${id}`,
    type === 'Polygon'
      ? [coordinates]
      : type === 'MultiPolygon'
        ? coordinates
        : null,
    first?.confidence,
  );
}

interface GoogleColumns {
  geometry: number;
  confidence: number;
  plusCode: number;
}

export function googleColumns(header: string[]): GoogleColumns {
  const at = (name: string) => {
    const index = header.findIndex(
      (column) => column.replace(/^\uFEFF/, '').trim() === name,
    );
    if (index < 0) {
      throw new Error(
        `Column "${name}" is missing: this is not a Google Open Buildings polygons file (the "points" files have no geometry).`,
      );
    }
    return index;
  };
  return {
    geometry: at('geometry'),
    confidence: at('confidence'),
    plusCode: at('full_plus_code'),
  };
}

export function googleBuilding(
  row: string[],
  columns: GoogleColumns,
): BuildingRecord | null {
  const plusCode = row[columns.plusCode]?.trim();
  if (!plusCode) return null;
  return buildingRecord(
    `gob:${plusCode}`,
    parseWktPolygons(row[columns.geometry] ?? ''),
    row[columns.confidence]?.trim() || null,
  );
}

/** Splits a CSV line; quotes protect the commas of the geometry. */
export function splitCsv(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (const char of line.replace(/\r$/, '')) {
    if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) {
      cells.push(cell);
      cell = '';
    } else cell += char;
  }
  cells.push(cell);
  return cells;
}

/** `POLYGON(…)` or `MULTIPOLYGON(…)` as nested coordinates, by way of JSON. */
function parseWktPolygons(wkt: string): unknown {
  const match = /^\s*(MULTI)?POLYGON\s*(\([-+\d.eE\s,()]+\))\s*$/i.exec(wkt);
  if (!match) return null;
  const json = match[2]
    .replace(/([-+\d.eE]+)\s+([-+\d.eE]+)/g, '[$1,$2]')
    .replace(/\(/g, '[')
    .replace(/\)/g, ']');
  try {
    const coordinates: unknown = JSON.parse(json);
    return match[1] ? coordinates : [coordinates];
  } catch {
    return null;
  }
}

/** One malformed ring would make PostGIS refuse the whole batch: checked here. */
function buildingRecord(
  id: string,
  polygons: unknown,
  confidence: unknown,
): BuildingRecord | null {
  if (!Array.isArray(polygons) || polygons.length === 0) return null;
  const valid = polygons.every(
    (rings) =>
      Array.isArray(rings) && rings.length > 0 && rings.every(isClosedRing),
  );
  if (!valid) return null;
  const wkt = multiPolygonWkt({ type: 'MultiPolygon', coordinates: polygons });
  if (!wkt) return null;

  const [longitude, latitude] = middleOf((polygons as Ring[][])[0][0]);
  const score =
    confidence === null || confidence === undefined ? NaN : Number(confidence);
  return {
    id,
    wkt,
    longitude,
    latitude,
    confidence: score >= 0 && score <= 1 ? score : null,
  };
}

function isClosedRing(ring: unknown): ring is Ring {
  if (!Array.isArray(ring) || ring.length < 4) return false;
  const inRange = ring.every(
    (point) =>
      Array.isArray(point) &&
      Number.isFinite(point[0]) &&
      Number.isFinite(point[1]) &&
      Math.abs(point[0] as number) <= 180 &&
      Math.abs(point[1] as number) <= 90,
  );
  if (!inRange) return false;
  const [first, last] = [ring[0], ring[ring.length - 1]] as Ring;
  return first[0] === last[0] && first[1] === last[1];
}

function middleOf(ring: Ring): [number, number] {
  let [west, south] = ring[0];
  let [east, north] = ring[0];
  for (const [lng, lat] of ring) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return [(west + east) / 2, (south + north) / 2];
}
