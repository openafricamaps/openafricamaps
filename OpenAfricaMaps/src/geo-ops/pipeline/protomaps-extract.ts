import { fetchWithTimeout } from '../boundaries/fetch-with-timeout';
import type { PrismaService } from '../../prisma/prisma.service';
import { runTool } from '../../tools/tool-runner';

/**
 * The Protomaps branch of BUILD_TILES: no tiles are generated here. Protomaps
 * publishes a world basemap every day (one PMTiles file, about 140 GB, read
 * with HTTP range requests); `pmtiles extract` copies the rectangle covering
 * the installed countries into a local file, which the API then serves like
 * any other basemap. Protomaps is only contacted during this job.
 *
 * Their addresses may change (they say so): both are configurable.
 */

/** [west, south, east, north] in degrees. */
export type Bbox = [number, number, number, number];

export interface ProtomapsBuild {
  /** File name, e.g. 20261116.pmtiles. */
  key: string;
  /** Schema version of the tiles, e.g. 4.15.2. */
  version: string;
}

export interface ProtomapsPlan {
  build: ProtomapsBuild;
  url: string;
  bbox: Bbox;
}

/** The styles we generate (@protomaps/basemaps 5) read schema 4.x only. */
export const SUPPORTED_SCHEMA_MAJOR = 4;
/** Protomaps tiles stop at zoom 15. */
export const PROTOMAPS_MAXZOOM = 15;
/** Around each installed country, in degrees (~55 km at the equator). */
export const BBOX_MARGIN_DEGREES = 0.5;
/** Web Mercator stops at ±85.0511°. */
const MAX_LATITUDE = 85.0511;

const LIST_TIMEOUT_MS = 30_000;

export function protomapsUrls(env: NodeJS.ProcessEnv = process.env): {
  builds: string;
  files: string;
} {
  return {
    builds:
      env.OAM_PROTOMAPS_BUILDS_URL?.trim() ||
      'https://build-metadata.protomaps.dev/builds.json',
    files: (
      env.OAM_PROTOMAPS_FILES_URL?.trim() || 'https://build.protomaps.com'
    ).replace(/\/+$/, ''),
  };
}

/**
 * Pure: the newest daily build, provided its schema is one our styles can
 * draw. A new major version is refused rather than served with styles that
 * would show a blank map.
 */
export function pickBuild(list: unknown): ProtomapsBuild {
  if (!Array.isArray(list)) {
    throw new Error('the Protomaps build list is not an array');
  }
  const builds = list
    .filter(
      (b): b is ProtomapsBuild =>
        !!b &&
        typeof (b as ProtomapsBuild).key === 'string' &&
        /^\d{8}\.pmtiles$/.test((b as ProtomapsBuild).key) &&
        typeof (b as ProtomapsBuild).version === 'string',
    )
    .sort((a, b) => a.key.localeCompare(b.key));
  const newest = builds.at(-1);
  if (!newest) throw new Error('the Protomaps build list is empty');
  const major = Number(newest.version.split('.')[0]);
  if (major !== SUPPORTED_SCHEMA_MAJOR) {
    throw new Error(
      `Protomaps build ${newest.key} uses schema ${newest.version}; this version of OpenAfricaMaps reads ${SUPPORTED_SCHEMA_MAJOR}.x only (update OpenAfricaMaps)`,
    );
  }
  return { key: newest.key, version: newest.version };
}

/**
 * Pure: one rectangle around every extent, widened by `margin` and kept on
 * the Web Mercator grid. It also shows part of the neighbouring countries.
 */
export function coveringBbox(extents: Bbox[], margin: number): Bbox {
  if (extents.length === 0) throw new Error('no extent to cover');
  const clamp = (value: number, limit: number) =>
    Math.min(limit, Math.max(-limit, value));
  const round = (value: number) => Math.round(value * 1e5) / 1e5;
  return [
    round(clamp(Math.min(...extents.map((e) => e[0])) - margin, 180)),
    round(clamp(Math.min(...extents.map((e) => e[1])) - margin, MAX_LATITUDE)),
    round(clamp(Math.max(...extents.map((e) => e[2])) + margin, 180)),
    round(clamp(Math.max(...extents.map((e) => e[3])) + margin, MAX_LATITUDE)),
  ];
}

/**
 * Extents of the imported countries, from their boundaries (COD-AB). A
 * country without one would be cut off the map: that is an error, not a gap.
 */
async function importedExtents(prisma: PrismaService): Promise<Bbox[]> {
  const rows = await prisma.$queryRaw<
    Array<{
      code: string;
      west: number | null;
      south: number | null;
      east: number | null;
      north: number | null;
    }>
  >`
    SELECT code,
           ST_XMin(e)::float8 AS west, ST_YMin(e)::float8 AS south,
           ST_XMax(e)::float8 AS east, ST_YMax(e)::float8 AS north
      FROM (SELECT code, COALESCE(bbox, ST_Envelope(boundary)) AS e
              FROM countries
             WHERE status::text <> 'DISABLED' AND "lastImportedAt" IS NOT NULL) c
     ORDER BY code`;
  if (rows.length === 0)
    throw new Error('No imported country: import one first.');
  const missing = rows.filter((r) => r.west === null).map((r) => r.code);
  if (missing.length > 0) {
    throw new Error(
      `extent unknown for ${missing.join(', ')} (administrative boundaries not imported)`,
    );
  }
  return rows.map((r) => [r.west, r.south, r.east, r.north] as Bbox);
}

/** Which build to cut, from where, and which rectangle. Nothing is downloaded yet. */
export async function planProtomapsExtract(
  prisma: PrismaService,
  env: NodeJS.ProcessEnv = process.env,
): Promise<ProtomapsPlan> {
  const urls = protomapsUrls(env);
  const bbox = coveringBbox(await importedExtents(prisma), BBOX_MARGIN_DEGREES);
  let response: Response;
  try {
    response = await fetchWithTimeout(urls.builds, LIST_TIMEOUT_MS);
  } catch (error) {
    throw new Error(`${urls.builds} unreachable: ${String(error)}`, {
      cause: error,
    });
  }
  if (!response.ok) {
    throw new Error(`${urls.builds} answered HTTP ${response.status}`);
  }
  const build = pickBuild(await response.json());
  return { build, url: `${urls.files}/${build.key}`, bbox };
}

/** Same build, same rectangle: the basemap in service is already this one. */
export function samePlan(
  plan: ProtomapsPlan,
  served: { source?: { build: string }; bbox?: Bbox } | null,
): boolean {
  return (
    !!served &&
    served.source?.build === plan.build.key &&
    JSON.stringify(served.bbox) === JSON.stringify(plan.bbox)
  );
}

/** Copies the rectangle into `output` (relative to the data directory). */
export async function extractProtomaps(
  plan: ProtomapsPlan,
  output: string,
  log: (line: string) => void,
): Promise<void> {
  // pmtiles draws a progress bar: keep one update every 30 s in the job log.
  let lastProgress = 0;
  await runTool(
    {
      tool: 'pmtiles',
      args: (ctx) => [
        'extract',
        plan.url,
        ctx.data(output),
        `--bbox=${plan.bbox.join(',')}`,
        `--maxzoom=${PROTOMAPS_MAXZOOM}`,
      ],
    },
    (raw) => {
      const line = raw.split('\r').pop()?.trim() ?? '';
      if (!line) return;
      if (/\d+%/.test(line) && /\|/.test(line)) {
        if (Date.now() - lastProgress < 30_000) return;
        lastProgress = Date.now();
      }
      log(line);
    },
  );
}
