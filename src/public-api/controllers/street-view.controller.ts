import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { parseLatLng } from '../coordinates';
import { EndpointScope } from '../decorators/endpoint-scope.decorator';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import {
  StreetViewService,
  type StreetViewProvider,
} from '../street-view/street-view.service';

@ApiTags('Public · Street View')
@Controller('street-view')
@PublicApiEndpoint()
@EndpointScope('imagery')
export class PublicStreetViewController {
  constructor(private readonly streetView: StreetViewService) {}

  @Get('nearby')
  @ApiOperation({
    summary: 'Find street-level photos near a coordinate (Panoramax / Mapillary)',
  })
  @ApiQuery({ name: 'at', required: true, example: '12.6392,-8.0028' })
  @ApiQuery({ name: 'radius', required: false, example: '100' })
  @ApiQuery({ name: 'limit', required: false, example: '10' })
  @ApiQuery({ name: 'heading', required: false, example: '90' })
  @ApiQuery({
    name: 'provider',
    required: false,
    enum: ['panoramax', 'mapillary'],
  })
  async nearby(
    @Query('at') atRaw: string | undefined,
    @Query('radius') radiusRaw: string | undefined,
    @Query('limit') limitRaw: string | undefined,
    @Query('heading') headingRaw: string | undefined,
    @Query('provider') providerRaw: string | undefined,
  ) {
    if (!atRaw || atRaw.trim() === '') {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        'Query parameter "at" (lat,lng) is required.',
        'at',
      );
    }
    const at = parseLatLng(atRaw, 'at');
    const radiusMeters = parsePositiveInt(radiusRaw, 100, 10, 5_000, 'radius');
    const limit = parsePositiveInt(limitRaw, 10, 1, 50, 'limit');
    const heading =
      headingRaw !== undefined && headingRaw.trim() !== ''
        ? parseHeading(headingRaw)
        : undefined;
    const provider = parseProvider(providerRaw);

    const { images, providersUsed } = await this.streetView.nearby({
      at,
      radiusMeters,
      limit,
      heading,
      provider,
    });
    return {
      data: images,
      meta: { count: images.length, providers: providersUsed },
    };
  }

  @Get('images/:provider/:id')
  @ApiOperation({
    summary: 'Fetch metadata & image URLs for a single street-level frame',
  })
  @ApiParam({ name: 'provider', enum: ['panoramax', 'mapillary'] })
  @ApiParam({ name: 'id', example: 'pic-123' })
  @ApiQuery({ name: 'collection', required: false })
  async getImage(
    @Param('provider') providerRaw: string,
    @Param('id') id: string,
    @Query('collection') collectionId?: string,
  ) {
    const provider = parseProvider(providerRaw);
    if (!provider) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        'Parameter "provider" must be "panoramax" or "mapillary".',
        'provider',
      );
    }
    const image = await this.streetView.getImage(provider, id, collectionId);
    return { data: image };
  }
}

function parseProvider(
  raw: string | undefined,
): StreetViewProvider | undefined {
  if (!raw || raw.trim() === '') return undefined;
  const v = raw.trim().toLowerCase();
  if (v === 'panoramax' || v === 'mapillary') return v;
  throw PublicApiError.badRequest(
    PublicErrorCode.INVALID_PARAMETER,
    'Parameter "provider" must be "panoramax" or "mapillary".',
    'provider',
  );
}

function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
  field: string,
): number {
  if (!raw || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `Parameter "${field}" must be between ${min} and ${max}.`,
      field,
    );
  }
  return Math.round(n);
}

function parseHeading(raw: string): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 360) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Parameter "heading" must be between 0 and 360 degrees.',
      'heading',
    );
  }
  return n;
}
