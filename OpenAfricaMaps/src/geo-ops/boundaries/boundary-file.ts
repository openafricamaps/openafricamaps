import { toSlug } from '../../common/utils/slug.util';

/** An administrative area, as the import writes it. */
export interface AreaRow {
  level: number;
  /** Unique in its level. */
  code: string;
  /** Code of its area in the level above; null = found from its position. */
  parent: string | null;
  name: string;
  /** Its own kind ("District"), when it is not the one of its level. */
  localType: string | null;
  names: Array<{ lang: string; name: string }>;
  /** A GeoJSON MultiPolygon. */
  geojson: string;
}

export interface LevelName {
  singular: string;
  plural: string;
}

/** The `openafricamaps` member, before the areas. */
export interface BoundaryAbout {
  country?: string;
  source?: string;
  /** What the people who use the file have to mention. */
  attribution?: string | null;
  levels?: Record<string, LevelName>;
  [other: string]: unknown;
}

export interface Boundaries {
  about: BoundaryAbout;
  /** The outline of the country: a GeoJSON MultiPolygon. */
  outline: string | null;
  areas: AreaRow[];
}

/** 0 is the country, 1 its largest areas. */
const MAX_LEVEL = 4;

interface Feature {
  properties?: Record<string, unknown> | null;
  geometry?: { type?: unknown; coordinates?: unknown } | null;
}

/**
 * Reads the boundaries of a country from GeoJSON.
 *
 * The files of OpenAfricaMaps give for each area `level`, `code`, `parent` and
 * `name`. Those of other sources are read too: only the name is required, under
 * one of the usual fields (COD-AB, geoBoundaries). `level` is the one of areas
 * that do not say theirs.
 */
export function parseBoundaries(text: string, level = 1): Boundaries {
  let content: { features?: unknown; openafricamaps?: BoundaryAbout } | null;
  try {
    content = JSON.parse(text) as typeof content;
  } catch (cause) {
    throw new Error('this is not a GeoJSON file', { cause });
  }
  if (!Array.isArray(content?.features)) {
    throw new Error('this is not a GeoJSON file: it has no "features"');
  }

  const result: Boundaries = {
    about: content.openafricamaps ?? {},
    outline: null,
    areas: [],
  };
  (content.features as Feature[]).forEach((feature, i) => {
    try {
      const area = readArea(feature, level);
      if (area.level > 0) result.areas.push(area);
      else if (result.outline) throw new Error('a second outline (level 0)');
      else result.outline = area.geojson;
    } catch (cause) {
      throw new Error(`feature ${i + 1}: ${(cause as Error).message}`, {
        cause,
      });
    }
  });
  return result;
}

/** One file by level, or a single file: all their areas together. */
export function mergeBoundaries(parts: Boundaries[]): Boundaries {
  const areas = parts.flatMap((part) => part.areas);
  if (!areas.some((area) => area.level === 1)) {
    throw new Error('there is no area of level 1');
  }
  giveCodes(areas);
  return {
    about: Object.assign(
      {},
      ...parts.map((part) => part.about),
    ) as BoundaryAbout,
    outline: parts.find((part) => part.outline)?.outline ?? null,
    areas,
  };
}

/** One area a line: the changes between two versions stay readable. */
export function formatBoundaries(boundaries: Boundaries): string {
  const line = (properties: object, geojson: string) =>
    `{"type":"Feature","properties":${JSON.stringify(properties)},"geometry":${geojson}}`;
  const lines = boundaries.areas.map(({ geojson, names, localType, ...area }) =>
    line(
      {
        ...area,
        ...(localType && { localType }),
        ...(names.length > 0 && {
          names: Object.fromEntries(names.map((n) => [n.lang, n.name])),
        }),
      },
      geojson,
    ),
  );
  if (boundaries.outline) {
    lines.unshift(line({ level: 0, name: 'country' }, boundaries.outline));
  }
  return (
    `{"type":"FeatureCollection","openafricamaps":${JSON.stringify(boundaries.about)},"features":[\n` +
    `${lines.join(',\n')}\n]}\n`
  );
}

function readArea(feature: Feature, defaultLevel: number): AreaRow {
  // ADM1_FR and adm1_fr are the same field, before and after 2025.
  const fields = new Map(
    Object.entries(feature?.properties ?? {}).map(([key, value]) => [
      key.toLowerCase(),
      value,
    ]),
  );
  const first = (...keys: string[]) => {
    for (const key of keys) {
      const value = fields.get(key);
      if (typeof value === 'string' && value.trim()) return value.trim();
      if (typeof value === 'number') return String(value);
    }
    return null;
  };

  const level = levelOf(fields, defaultLevel);
  const adm = `adm${level}`;
  const name = first(
    'name',
    'nom',
    'shapename',
    ...['name', 'fr', 'pt', 'es', 'en', 'ar'].map((end) => `${adm}_${end}`),
  );
  if (!name) {
    throw new Error(
      `no name. Its fields are: ${[...fields.keys()].join(', ') || 'none'}. Call "name" the one with the name`,
    );
  }
  const names = fields.get('names');
  return {
    level,
    code: first('code', `${adm}_pcode`, 'pcode', 'shapeid') ?? '',
    parent: level > 1 ? first('parent', `adm${level - 1}_pcode`) : null,
    name,
    localType: first('localtype'),
    names:
      names && typeof names === 'object'
        ? Object.entries(names)
            .filter(([, other]) => typeof other === 'string' && other)
            .map(([lang, other]) => ({ lang, name: other as string }))
        : [],
    geojson: outlineOf(feature?.geometry, name),
  };
}

function levelOf(fields: Map<string, unknown>, defaultLevel: number): number {
  const stated =
    fields.get('level') ??
    /^ADM(\d)$/.exec(String(fields.get('shapetype')))?.[1];
  if (stated !== undefined && stated !== null) {
    const level = Number(stated);
    if (Number.isInteger(level) && level >= 0 && level <= MAX_LEVEL) {
      return level;
    }
    throw new Error(`its level is ${JSON.stringify(stated)}, not 0 to 4`);
  }
  // An area of COD-AB also has the codes of those that it is part of.
  for (let level = MAX_LEVEL; level >= 0; level--) {
    if (fields.get(`adm${level}_pcode`)) return level;
  }
  return defaultLevel;
}

function outlineOf(geometry: Feature['geometry'], name: string): string {
  const { type, coordinates } = geometry ?? {};
  if (type !== 'Polygon' && type !== 'MultiPolygon') {
    throw new Error(
      `${name} is not an area (${typeof type === 'string' ? type : 'no geometry'}): only Polygon and MultiPolygon are read`,
    );
  }
  checkPositions(coordinates, name);
  return JSON.stringify({
    type: 'MultiPolygon',
    coordinates: type === 'Polygon' ? [coordinates] : coordinates,
  });
}

function checkPositions(coordinates: unknown, name: string): void {
  if (!Array.isArray(coordinates)) throw new Error(`${name} has no outline`);
  if (Array.isArray(coordinates[0])) {
    for (const part of coordinates) checkPositions(part, name);
    return;
  }
  const [longitude, latitude] = coordinates as unknown[];
  if (!(Math.abs(Number(longitude)) <= 180 && Math.abs(Number(latitude)) <= 90))
    throw new Error(
      `${name} is not in longitude and latitude (${String(longitude)}, ${String(latitude)}): export the file in WGS 84 (EPSG:4326)`,
    );
}

/** The areas that have no code take one from their name. */
function giveCodes(areas: AreaRow[]): void {
  const used = new Set<string>();
  const key = (level: number, code: string) => `${level}:${code}`;
  for (const { level, code, name } of areas) {
    if (!code) continue;
    if (used.has(key(level, code))) {
      throw new Error(`the code ${code} (${name}) is twice in level ${level}`);
    }
    used.add(key(level, code));
  }
  for (const area of areas) {
    if (area.code) continue;
    const base = toSlug(area.name, 100) || 'area';
    let code = base;
    for (let n = 2; used.has(key(area.level, code)); n++) code = `${base}-${n}`;
    used.add(key(area.level, code));
    area.code = code;
  }
}
