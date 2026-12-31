import { Get, Param, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { MAP_REQUESTS } from '../../common/map-requests';
import { GeoAdminController } from '../../geo-ops/geo-admin-controller.decorator';
import { configuredProvider } from '../../tools/basemap-meta';
import { BasemapReader } from '../maps/basemap.reader';
import { MapsService } from '../maps/maps.service';
import { sendBasemapTile } from '../maps/vector-tile';

const TILES = '/v1/admin/geo/map/basemap/{z}/{x}/{y}';
/** Only there to build the style: its addresses are given without it. */
const ORIGIN = 'http://localhost';

interface Style {
  metadata?: Record<string, unknown>;
  glyphs: string;
  sprite: string;
  sources: Record<string, { tiles: string[] }>;
  layers: Array<{ source?: string }>;
}

/**
 * The basemap under the data of the administration. The public addresses ask
 * for an API key, which the administration pages do not have.
 */
@GeoAdminController()
export class AdminBasemapController {
  constructor(
    private readonly basemap: BasemapReader,
    private readonly maps: MapsService,
  ) {}

  @Get('map/style/:theme')
  @Throttle(MAP_REQUESTS)
  @ApiOperation({
    summary: 'Basemap style of the administration, light or dark',
    description:
      'Its addresses are paths of this service. Without a basemap, only the background is left.',
  })
  @ApiParam({ name: 'theme', enum: ['light', 'dark'] })
  @ApiQuery({ name: 'lang', enum: ['en', 'fr'], required: false })
  async style(@Param('theme') theme: string, @Query('lang') lang?: string) {
    const style = (await this.maps.style(theme, `${ORIGIN}/v1`, {
      lang: lang === 'en' ? 'en' : 'fr',
    })) as unknown as Style;
    const { basemap } = style.sources;
    const used = await this.basemap.basemap();
    const built = used !== null;
    return {
      ...style,
      metadata: {
        ...style.metadata,
        'oam:provider': used?.meta.provider ?? null,
        /** The one chosen in the settings: not built yet when it differs. */
        'oam:chosen': configuredProvider(),
      },
      glyphs: style.glyphs.slice(ORIGIN.length),
      sprite: style.sprite.slice(ORIGIN.length),
      sources: built
        ? { basemap: { ...basemap, tiles: [`${TILES}?v=${used.version}`] } }
        : {},
      // The data layers draw the boundaries themselves.
      layers: style.layers.filter(
        ({ source }) => !source || (built && source === 'basemap'),
      ),
    };
  }

  @Get('map/basemap/:z/:x/:y')
  @Throttle(MAP_REQUESTS)
  @ApiOperation({ summary: 'Basemap tile of the administration' })
  async tile(
    @Param('z') z: string,
    @Param('x') x: string,
    @Param('y') y: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    await sendBasemapTile(this.basemap, { z, x, y }, req, res);
  }
}
