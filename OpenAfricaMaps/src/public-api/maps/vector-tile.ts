import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import type { Request, Response } from 'express';
import { keepAnswer } from '../controllers/cache-policy';
import { matchesEtag } from '../controllers/ranged-file';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import type { BasemapReader } from './basemap.reader';

const gzipAsync = promisify(gzip);

/** OpenMapTiles stops at 14, Protomaps at 15; MapLibre overzooms beyond. */
const DEFAULT_MAX_ZOOM = 14;
const PROTOMAPS_MAX_ZOOM = 15;

export const KEPT_SECONDS = 3600;

/** Parses z/x/y (y may end with .pbf, .mvt, .png, .jpg, .jpeg or .webp). */
export function parseTile(
  zRaw: string,
  xRaw: string,
  yRaw: string,
  maxZoom = DEFAULT_MAX_ZOOM,
): { z: number; x: number; y: number } {
  const z = Number(zRaw);
  const x = Number(xRaw);
  const y = Number(yRaw.replace(/\.(pbf|mvt|png|jpe?g|webp)$/i, ''));
  const max = 2 ** z;
  if (
    ![z, x, y].every(Number.isInteger) ||
    z < 0 ||
    z > maxZoom ||
    x < 0 ||
    y < 0 ||
    x >= max ||
    y >= max
  ) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `Invalid tile ${zRaw}/${xRaw}/${yRaw} (zoom 0 to ${maxZoom}).`,
    );
  }
  return { z, x, y };
}

/** Answers with a tile, or 204 when there is nothing to draw in it. */
export async function sendTile(
  req: Request,
  res: Response,
  tile: Buffer | null,
): Promise<void> {
  if (!tile?.length) {
    res.status(204).end();
    return;
  }
  res.type('application/vnd.mapbox-vector-tile');
  const acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  if (acceptsGzip) {
    res.setHeader('Content-Encoding', 'gzip');
    res.send(await gzipAsync(tile));
  } else {
    res.send(tile);
  }
}

export async function sendBasemapTile(
  basemap: BasemapReader,
  { z, x, y }: { z: string; x: string; y: string },
  req: Request,
  res: Response,
): Promise<void> {
  parseTile(z, x, y, PROTOMAPS_MAX_ZOOM);
  const active = await basemap.basemap();
  if (!active) {
    throw PublicApiError.unavailable(
      PublicErrorCode.TILES_NOT_READY,
      'No basemap yet: it is built after the first country import (oam tiles).',
    );
  }
  const coords = parseTile(z, x, y, active.meta.maxzoom);
  const etag = `"${active.version}"`;
  if (matchesEtag(req.headers['if-none-match'], etag)) {
    keepAnswer(req, res, KEPT_SECONDS);
    res.setHeader('ETag', etag);
    res.status(304).end();
    return;
  }

  const tile = await basemap.tile(coords.z, coords.x, coords.y);
  keepAnswer(req, res, KEPT_SECONDS);
  res.setHeader('ETag', `"${tile?.version ?? active.version}"`);
  await sendTile(req, res, tile?.data ?? null);
}
