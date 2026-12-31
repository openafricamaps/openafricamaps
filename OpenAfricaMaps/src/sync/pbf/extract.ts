import { createWriteStream } from 'fs';
import { readFile, rename, stat, writeFile } from 'fs/promises';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { fetchCheckingRedirects } from '../../common/utils/safe-fetch.util';
import { africanCountry } from '../../geo-ops/catalog/africa-countries';
import {
  dataPath,
  ensureDataArea,
  relativeDataPath,
} from '../../tools/data-dir';

/**
 * OpenStreetMap extracts, one file per Geofabrik region.
 *
 * Geofabrik rebuilds each extract once a day. The local copy is reused as
 * long as Geofabrik does not announce a newer one (HTTP `Last-Modified`):
 * that check is a HEAD request, so an unchanged country costs nothing.
 *
 * Files are named after the REGION, not the country: Senegal and The Gambia
 * share "senegal-and-gambia", downloaded once.
 */

export interface ExtractInfo {
  region: string;
  /** Absolute path of the .osm.pbf file. */
  path: string;
  /** Path relative to the data directory, for tool arguments. */
  relativePath: string;
  /** Publication time of the extract (Geofabrik `Last-Modified`). */
  timestamp: Date | null;
  /** True when this call downloaded a new file. */
  downloaded: boolean;
}

interface ExtractMeta {
  url: string;
  lastModified: string | null;
  downloadedAt: string;
}

function baseUrl(): string {
  return (
    process.env.OAM_EXTRACTS_BASE_URL?.trim() || 'https://download.geofabrik.de'
  ).replace(/\/+$/, '');
}

const SAFE_OSM_REGION_REGEX = /^[a-z0-9-]+(?:\/[a-z0-9-]+)+$/;

function assertSafeRegion(region: string): string {
  const trimmed = region.trim();
  if (!SAFE_OSM_REGION_REGEX.test(trimmed)) {
    throw new Error(
      `Invalid OSM region path "${region}": expected lowercase path like "africa/mali".`,
    );
  }
  return trimmed;
}

export function extractUrl(region: string): string {
  return `${baseUrl()}/${assertSafeRegion(region)}-latest.osm.pbf`;
}

export function extractFileName(region: string): string {
  const safe = assertSafeRegion(region);
  return `${safe.split('/').pop()}-latest.osm.pbf`;
}

/**
 * The Geofabrik region of a country: its `osmRegion` when it is a full path
 * ("africa/mali"), otherwise the catalogue entry.
 */
export function regionOf(country: {
  code: string;
  osmRegion: string | null;
}): string {
  if (country.osmRegion?.includes('/')) return country.osmRegion;
  const known = africanCountry(country.code);
  if (known) return known.geofabrik;
  throw new Error(
    `No OSM extract known for ${country.code}: set its region (e.g. "africa/mali").`,
  );
}

/** Publication time of the remote extract, or null when it cannot be read. */
export async function remoteExtractTimestamp(
  region: string,
): Promise<Date | null> {
  try {
    const response = await fetchCheckingRedirects(extractUrl(region), {
      method: 'HEAD',
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) return null;
    return parseHttpDate(response.headers.get('last-modified'));
  } catch {
    return null;
  }
}

/** Publication time of the local copy, or null when there is none. */
export async function localExtractTimestamp(
  region: string,
): Promise<Date | null> {
  const meta = await readMeta(region);
  return meta ? parseHttpDate(meta.lastModified) : null;
}

/**
 * Returns the extract of a region, downloading it only when there is no local
 * copy or Geofabrik publishes a newer one.
 *
 * The download goes to a temporary name and is renamed when complete: an
 * interrupted download never leaves a truncated file behind.
 */
export async function ensureExtract(
  region: string,
  onProgress?: (message: string) => void,
): Promise<ExtractInfo> {
  await ensureDataArea('extracts');
  const fileName = extractFileName(region);
  const path = dataPath('extracts', fileName);
  const relativePath = relativeDataPath('extracts', fileName);

  const [local, remote] = await Promise.all([
    localCopy(region),
    remoteExtractTimestamp(region),
  ]);

  if (local && (!remote || (local.timestamp && remote <= local.timestamp))) {
    onProgress?.(
      remote
        ? `Extract ${fileName} is up to date.`
        : `Geofabrik unreachable: using the local ${fileName}.`,
    );
    return {
      region,
      path,
      relativePath,
      timestamp: local.timestamp,
      downloaded: false,
    };
  }

  const url = extractUrl(region);
  onProgress?.(`Downloading ${url}…`);
  const response = await fetchCheckingRedirects(url);
  if (!response.ok || !response.body) {
    throw new Error(`Download of ${url} failed: HTTP ${response.status}.`);
  }
  const temporary = `${path}.part`;
  await pipeline(
    Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
    createWriteStream(temporary),
  );
  await rename(temporary, path);

  const lastModified = response.headers.get('last-modified');
  await writeMeta(region, {
    url,
    lastModified,
    downloadedAt: new Date().toISOString(),
  });
  const size = (await stat(path)).size;
  onProgress?.(`Downloaded ${fileName} (${(size / 1e6).toFixed(0)} MB).`);
  return {
    region,
    path,
    relativePath,
    timestamp: parseHttpDate(lastModified),
    downloaded: true,
  };
}

async function localCopy(
  region: string,
): Promise<{ timestamp: Date | null } | null> {
  try {
    await stat(dataPath('extracts', extractFileName(region)));
  } catch {
    return null;
  }
  return { timestamp: await localExtractTimestamp(region) };
}

function metaPath(region: string): string {
  return dataPath('extracts', `${extractFileName(region)}.meta.json`);
}

async function readMeta(region: string): Promise<ExtractMeta | null> {
  try {
    return JSON.parse(await readFile(metaPath(region), 'utf8')) as ExtractMeta;
  } catch {
    return null;
  }
}

async function writeMeta(region: string, meta: ExtractMeta): Promise<void> {
  await writeFile(metaPath(region), JSON.stringify(meta, null, 2));
}

function parseHttpDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
