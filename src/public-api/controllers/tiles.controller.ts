import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { gzipSync } from 'zlib';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import { BasemapReader } from '../maps/basemap.reader';
import { MapsService } from '../maps/maps.service';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';

/** OpenMapTiles stops at 14; MapLibre overzooms beyond. */
const MAX_ZOOM = 14;

/**
 * Vector tiles, loaded by MapLibre itself: when API keys are required, the
 * style puts the key in the tile URLs (`?key=`).
 */
@ApiTags('Public · Maps')
@Controller('tiles')
@PublicApiEndpoint()
export class PublicTilesController {
  constructor(
    private readonly basemap: BasemapReader,
    private readonly maps: MapsService,
  ) {}

  @Get('basemap/:z/:x/:y')
  @ApiOperation({ summary: 'Basemap tile (OpenMapTiles schema)' })
  @ApiParam({ name: 'y', example: '7.pbf' })
  async basemapTile(
    @Param('z') z: string,
    @Param('x') x: string,
    @Param('y') y: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const coords = parseTile(z, x, y);
    if (!(await this.basemap.basemap())) {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        'No basemap yet: it is built after the first country import (oam tiles).',
      );
    }
    const tile = await this.basemap.tile(coords.z, coords.x, coords.y);
    sendTile(req, res, tile?.data ?? null, tile?.version ?? null);
  }

  @Get('admin/:z/:x/:y')
  @ApiOperation({
    summary: 'Administrative boundaries tile (layer admin_area)',
  })
  async adminTile(
    @Param('z') z: string,
    @Param('x') x: string,
    @Param('y') y: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const coords = parseTile(z, x, y);
    const tile = await this.maps.adminTile(coords.z, coords.x, coords.y);
    sendTile(req, res, tile, null);
  }
}

/** Parses z/x/y (y may end with .pbf or .mvt) and checks the tile exists. */
export function parseTile(
  zRaw: string,
  xRaw: string,
  yRaw: string,
): { z: number; x: number; y: number } {
  const z = Number(zRaw);
  const x = Number(xRaw);
  const y = Number(yRaw.replace(/\.(pbf|mvt)$/i, ''));
  const max = 2 ** z;
  if (
    ![z, x, y].every(Number.isInteger) ||
    z < 0 ||
    z > MAX_ZOOM ||
    x < 0 ||
    y < 0 ||
    x >= max ||
    y >= max
  ) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `Invalid tile ${zRaw}/${xRaw}/${yRaw} (zoom 0 to ${MAX_ZOOM}).`,
    );
  }
  return { z, x, y };
}

function sendTile(
  req: Request,
  res: Response,
  tile: Buffer | null,
  version: string | null,
): void {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  if (version) res.setHeader('ETag', `"${version}"`);
  if (!tile) {
    res.status(204).end();
    return;
  }
  res.type('application/vnd.mapbox-vector-tile');
  const acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  if (acceptsGzip) {
    res.setHeader('Content-Encoding', 'gzip');
    res.send(gzipSync(tile));
  } else {
    res.send(tile);
  }
}
