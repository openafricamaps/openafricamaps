import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { createReadStream } from 'fs';
import type { Response } from 'express';
import { pipeline } from 'node:stream';
import { promisify } from 'util';
import { gzip } from 'zlib';
import { EndpointScope } from '../decorators/endpoint-scope.decorator';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import type { PublicRequest } from '../guards/public-request.types';
import { BasemapReader } from '../maps/basemap.reader';
import { MapsService } from '../maps/maps.service';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import { keepAnswer } from './cache-policy';
import { matchesEtag, parseByteRange } from './ranged-file';
import { API } from '../api-catalog';

const gzipAsync = promisify(gzip);

/** OpenMapTiles stops at 14, Protomaps at 15; MapLibre overzooms beyond. */
const DEFAULT_MAX_ZOOM = 14;
const PROTOMAPS_MAX_ZOOM = 15;

const KEPT_SECONDS = 3600;

/**
 * Vector tiles and PMTiles archive endpoint.
 * Uses async zlib compression and ETag 304 responses to avoid blocking Node's event loop.
 */
@ApiTags(API.mapTiles)
@Controller('maps/tiles')
@PublicApiEndpoint()
@EndpointScope('tiles')
export class PublicTilesController {
  constructor(
    private readonly basemap: BasemapReader,
    private readonly maps: MapsService,
  ) {}

  @Get('basemap.pmtiles')
  @ApiOperation({
    summary: 'Raw PMTiles basemap archive with HTTP Range support',
    description:
      'Supports byte-range requests (`206 Partial Content`) for direct CDN/PMTiles client access.',
  })
  async pmtilesArchive(
    @Req() req: PublicRequest,
    @Res() res: Response,
  ): Promise<void> {
    const info = await this.basemap.fileInfo();
    if (!info) {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        'No basemap yet: it is built after the first country import (oam tiles).',
      );
    }

    const etag = `"${info.version}"`;
    res.setHeader('Accept-Ranges', 'bytes');
    keepAnswer(req, res, KEPT_SECONDS);
    res.setHeader('ETag', etag);

    if (matchesEtag(req.headers['if-none-match'], etag)) {
      res.status(304).end();
      return;
    }

    const rangeHeader = req.headers.range;
    if (!rangeHeader) {
      res.status(200);
      res.type('application/vnd.pmtiles');
      res.setHeader('Content-Length', String(info.size));
      // `pipeline` closes the file when the client hangs up; `pipe` would not.
      pipeline(createReadStream(info.path), res, () => undefined);
      return;
    }

    const parsed = parseByteRange(rangeHeader, info.size);
    if (!parsed) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Range', `bytes */${info.size}`);
      res.status(416).end();
      return;
    }

    res.status(206);
    res.type('application/vnd.pmtiles');
    res.setHeader(
      'Content-Range',
      `bytes ${parsed.start}-${parsed.end}/${info.size}`,
    );
    res.setHeader('Content-Length', String(parsed.end - parsed.start + 1));
    pipeline(createReadStream(info.path, parsed), res, () => undefined);
  }

  @Get('basemap/:z/:x/:y')
  @ApiOperation({
    summary: 'Basemap tile (OpenMapTiles or Protomaps v4 schema)',
  })
  @ApiParam({ name: 'y', example: '7.pbf' })
  async basemapTile(
    @Param('z') z: string,
    @Param('x') x: string,
    @Param('y') y: string,
    @Req() req: PublicRequest,
    @Res() res: Response,
  ): Promise<void> {
    parseTile(z, x, y, PROTOMAPS_MAX_ZOOM);
    const active = await this.basemap.basemap();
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

    const tile = await this.basemap.tile(coords.z, coords.x, coords.y);
    await sendTile(
      req,
      res,
      tile?.data ?? null,
      tile?.version ?? active.version,
    );
  }

  @Get('admin/:z/:x/:y')
  @ApiOperation({
    summary: 'Administrative boundaries tile (layer admin_area)',
  })
  async adminTile(
    @Param('z') z: string,
    @Param('x') x: string,
    @Param('y') y: string,
    @Req() req: PublicRequest,
    @Res() res: Response,
  ): Promise<void> {
    const coords = parseTile(z, x, y);
    const tile = await this.maps.adminTile(coords.z, coords.x, coords.y);
    await sendTile(req, res, tile, null);
  }
}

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

async function sendTile(
  req: PublicRequest,
  res: Response,
  tile: Buffer | null,
  version: string | null,
): Promise<void> {
  keepAnswer(req, res, KEPT_SECONDS);
  if (version) res.setHeader('ETag', `"${version}"`);
  if (!tile) {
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
