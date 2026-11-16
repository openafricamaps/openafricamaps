import { Controller, Get, Param, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { MapsService } from '../maps/maps.service';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import type { PublicRequest } from '../guards/api-key.guard';
import { publicBaseUrl } from '../public-base-url';

@ApiTags('Public · Maps')
@Controller('maps')
@PublicApiEndpoint()
export class PublicMapsController {
  constructor(private readonly maps: MapsService) {}

  @Get('styles')
  @ApiOperation({
    summary: 'List the map styles available for the active basemap',
  })
  async catalogue(@Req() req: PublicRequest) {
    const styles = await this.maps.catalogue(publicBaseUrl(req));
    return { data: styles, meta: { count: styles.length } };
  }

  @Get('metadata')
  @ApiOperation({
    summary: 'Low-level map configuration',
    description:
      'Tile URLs, provider, schema and coverage, for clients that build their own style.',
  })
  async metadata(@Req() req: PublicRequest) {
    return { data: await this.maps.metadata(publicBaseUrl(req)) };
  }

  @Get('styles/:id')
  @ApiOperation({
    summary: 'Get a MapLibre style',
    description:
      'A `style.json` to pass to `new maplibregl.Map({ style })`. Tile URLs carry your key when the API requires one.',
  })
  @ApiParam({
    name: 'id',
    enum: ['light', 'dark', 'white', 'grayscale', 'black'],
    description:
      'Style identifier from GET /maps/styles (oam: light, dark; protomaps: light, dark, white, grayscale, black).',
  })
  @ApiQuery({
    name: 'lang',
    required: false,
    example: 'fr',
    description:
      'Preferred label language; falls back to local and Latin-script names.',
  })
  async style(
    @Param('id') id: string,
    @Query('lang') lang: string | undefined,
    @Req() req: PublicRequest,
    @Res() res: Response,
  ): Promise<void> {
    const language =
      lang && /^[a-z]{2,3}$/i.test(lang) ? lang.toLowerCase() : null;
    const styleJson = await this.maps.style(id, publicBaseUrl(req), {
      lang: language,
      key: req.apiContext?.presentedKey ?? null,
    });
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(styleJson);
  }
}
