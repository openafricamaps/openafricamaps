import { Get, Param, ParseEnumPipe, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiParam } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { MAP_REQUESTS } from '../../common/map-requests';
import { parseTile, sendTile } from '../../public-api/maps/vector-tile';
import {
  DATA_LAYERS,
  DataMapFilterDto,
  type DataLayer,
} from '../dto/data-map.dto';
import { GeoAdminController } from '../geo-admin-controller.decorator';
import { DataMapService } from '../map/data-map.service';

/** What the database holds, on a map: every country, open to callers or not. */
@GeoAdminController()
export class GeoDataMapController {
  constructor(private readonly dataMap: DataMapService) {}

  @Get('map/summary')
  @Throttle(MAP_REQUESTS)
  @ApiOperation({
    summary: 'Count the places, localities, areas and streets in the database',
  })
  async summary(@Query() filter: DataMapFilterDto) {
    return { data: await this.dataMap.summary(filter) };
  }

  @Get('map/tiles/:layer/:z/:x/:y')
  @Throttle(MAP_REQUESTS)
  @ApiOperation({
    summary: 'Vector tile of the places, localities or areas in the database',
    description:
      'Layer `points` (places and localities, grouped with their `count` below zoom 13), `areas`, or `outside`: what surrounds the countries.',
  })
  @ApiParam({ name: 'layer', enum: DATA_LAYERS })
  async tile(
    @Param('layer', new ParseEnumPipe(DATA_LAYERS)) layer: DataLayer,
    @Param('z') zRaw: string,
    @Param('x') xRaw: string,
    @Param('y') yRaw: string,
    @Query() filter: DataMapFilterDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const { z, x, y } = parseTile(zRaw, xRaw, yRaw);
    const tile = await this.dataMap.tile(layer, filter, z, x, y);
    // The state of the database now, also right after an import.
    res.setHeader('Cache-Control', 'no-store');
    await sendTile(req, res, tile);
  }
}
