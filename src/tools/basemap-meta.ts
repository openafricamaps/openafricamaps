import { readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import { setting } from '../settings/runtime-settings';

/**
 * Who made a basemap, and in which schema: written by the worker next to
 * `basemap.pmtiles`, read by the API to offer the styles that can draw it.
 *
 *   data/tiles/<version>/basemap.pmtiles
 *   data/tiles/<version>/meta.json
 *
 * The two families of styles are not interchangeable: OpenAfricaMaps styles
 * read the OpenMapTiles schema, Protomaps styles read the Protomaps v4 schema.
 */

export type BasemapProvider = 'oam' | 'protomaps';
export type BasemapSchema = 'openmaptiles' | 'protomaps-v4';

export const BASEMAP_PROVIDERS: readonly BasemapProvider[] = [
  'oam',
  'protomaps',
];

export const BASEMAP_META_FILE = 'meta.json';

export interface BasemapMeta {
  provider: BasemapProvider;
  schema: BasemapSchema;
  /** Highest zoom of the tiles; MapLibre overzooms beyond. */
  maxzoom: number;
  /** ISO date of the build, or null for builds made before meta.json existed. */
  builtAt: string | null;
  /** Protomaps only: the daily build the tiles were cut from. */
  source?: { build: string; version: string };
  /** Protomaps only: the rectangle cut, [west, south, east, north]. */
  bbox?: [number, number, number, number];
}

const SCHEMA_OF: Record<BasemapProvider, BasemapSchema> = {
  oam: 'openmaptiles',
  protomaps: 'protomaps-v4',
};

/** Builds made before meta.json existed: all of them came from Planetiler. */
export const LEGACY_META: BasemapMeta = {
  provider: 'oam',
  schema: 'openmaptiles',
  maxzoom: 14,
  builtAt: null,
};

/**
 * The provider of the next basemap: OAM_BASEMAP_PROVIDER, or the choice of the
 * administration (default `protomaps`). A typo fails
 * loudly instead of silently building the other basemap.
 */
export function configuredProvider(
  raw: string | undefined = setting('OAM_BASEMAP_PROVIDER'),
): BasemapProvider {
  const name = raw?.trim().toLowerCase() || 'protomaps';
  if ((BASEMAP_PROVIDERS as readonly string[]).includes(name)) {
    return name as BasemapProvider;
  }
  throw new Error(
    `OAM_BASEMAP_PROVIDER="${raw}" is not valid: use ${BASEMAP_PROVIDERS.join(' or ')}.`,
  );
}

/** Pure: validates the content of a meta.json. Throws on anything unexpected. */
export function parseBasemapMeta(raw: unknown): BasemapMeta {
  const value = raw as Partial<BasemapMeta> | null;
  if (!value || typeof value !== 'object') {
    throw new Error('meta.json is not an object');
  }
  const provider = value.provider as BasemapProvider;
  if (!BASEMAP_PROVIDERS.includes(provider)) {
    throw new Error(`unknown basemap provider "${String(value.provider)}"`);
  }
  if (value.schema !== SCHEMA_OF[provider]) {
    throw new Error(
      `schema "${String(value.schema)}" does not match provider ${provider}`,
    );
  }
  if (
    typeof value.maxzoom !== 'number' ||
    !Number.isInteger(value.maxzoom) ||
    value.maxzoom < 0 ||
    value.maxzoom > 15
  ) {
    throw new Error(`invalid maxzoom "${String(value.maxzoom)}"`);
  }
  return {
    provider,
    schema: value.schema,
    maxzoom: value.maxzoom,
    builtAt: typeof value.builtAt === 'string' ? value.builtAt : null,
    ...(value.source ? { source: value.source } : {}),
    ...(value.bbox ? { bbox: value.bbox } : {}),
  };
}

/**
 * The label of a build. A missing file means a build older than meta.json
 * (Planetiler); an unreadable one throws, so the version is not served with
 * styles that cannot draw it.
 */
export async function readBasemapMeta(
  versionDir: string,
): Promise<BasemapMeta> {
  let text: string;
  try {
    text = await readFile(join(versionDir, BASEMAP_META_FILE), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return LEGACY_META;
    throw error;
  }
  return parseBasemapMeta(JSON.parse(text));
}

export async function writeBasemapMeta(
  versionDir: string,
  meta: BasemapMeta,
): Promise<void> {
  await writeFile(
    join(versionDir, BASEMAP_META_FILE),
    `${JSON.stringify(parseBasemapMeta(meta), null, 2)}\n`,
  );
}

export function metaFor(
  provider: BasemapProvider,
  extra: Pick<BasemapMeta, 'source' | 'bbox'> = {},
): BasemapMeta {
  return {
    provider,
    schema: SCHEMA_OF[provider],
    maxzoom: provider === 'protomaps' ? 15 : 14,
    builtAt: new Date().toISOString(),
    ...extra,
  };
}
