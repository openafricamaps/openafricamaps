import { Controller, Get, Param, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { MapsService, resolveStyleId } from '../maps/maps.service';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import { PublicApiError } from '../public-api.errors';
import type { PublicRequest } from '../guards/api-key.guard';
import { publicBaseUrl } from '../public-base-url';

@ApiTags('Public · Maps')
@Controller('maps')
@PublicApiEndpoint()
export class PublicMapsController {
  constructor(private readonly maps: MapsService) {}

  @Get('styles')
  @ApiOperation({ summary: 'List the map styles' })
  catalogue(@Req() req: PublicRequest) {
    const styles = this.maps.catalogue(publicBaseUrl(req));
    return { data: styles, meta: { count: styles.length } };
  }

  @Get('metadata')
  @ApiOperation({
    summary: 'Low-level map configuration',
    description:
      'Tile URLs, schema and coverage, for clients that build their own style.',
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
  @ApiParam({ name: 'id', enum: ['light', 'dark'] })
  @ApiQuery({
    name: 'lang',
    required: false,
    example: 'fr',
    description: 'Preferred label language; falls back to Latin-script names.',
  })
  style(
    @Param('id') id: string,
    @Query('lang') lang: string | undefined,
    @Req() req: PublicRequest,
    @Res() res: Response,
  ): void {
    const theme = resolveStyleId(id);
    if (!theme) {
      throw PublicApiError.notFound(`Unknown style "${id}". See /maps/styles.`);
    }
    const language =
      lang && /^[a-z]{2,3}$/i.test(lang) ? lang.toLowerCase() : null;
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(
      this.maps.style(theme, publicBaseUrl(req), {
        lang: language,
        key: req.apiContext?.presentedKey ?? null,
      }),
    );
  }
}
