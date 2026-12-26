import { mkdir } from 'fs/promises';
import { isAbsolute, join, resolve } from 'path';

/**
 * Where generated data lives: OSM extracts, OSRM datasets, temporary files.
 * Large and rebuildable, never committed.
 *
 *   <OAM_DATA_DIR>/
 *     extracts/   <region>-latest.osm.pbf (+ .meta.json), working files
 *     osrm/       <profile>/<version>/<profile>.osrm.*  and  <profile>/current
 *     traffic/    segment speeds uploaded by the operator; the only area the API writes to
 *     tiles/      <version>/basemap.pmtiles (+ meta.json)  and  current
 *     sources/    Planetiler inputs: water polygons, Natural Earth (downloaded once)
 *     tmp/        merged extracts and other scratch files
 *
 * Defaults to `./data` (next to docker-compose.yml, mounted at /data in the
 * containers).
 */
export function dataDir(): string {
  const configured = process.env.OAM_DATA_DIR?.trim() || 'data';
  return isAbsolute(configured)
    ? configured
    : resolve(process.cwd(), configured);
}

export type DataArea =
  'extracts' | 'osrm' | 'traffic' | 'tiles' | 'offline' | 'sources' | 'tmp';

/** Absolute path of `parts` inside a data area. */
export function dataPath(area: DataArea, ...parts: string[]): string {
  return join(dataDir(), area, ...parts);
}

/** Path relative to the data directory, with forward slashes (tool arguments). */
export function relativeDataPath(area: DataArea, ...parts: string[]): string {
  return [area, ...parts].join('/');
}

export async function ensureDataArea(area: DataArea): Promise<string> {
  const path = dataPath(area);
  await mkdir(path, { recursive: true });
  return path;
}

/** File name of the basemap inside a version of data/tiles. */
export const BASEMAP_FILE = 'basemap.pmtiles';

/** Segment speeds, inside data/traffic. */
export const TRAFFIC_FILE = 'traffic-overrides.csv';
