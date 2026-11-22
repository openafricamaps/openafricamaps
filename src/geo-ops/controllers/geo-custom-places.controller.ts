import { Body, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { GeoAdminController } from '../geo-admin-controller.decorator';
import {
  CustomPlacesService,
  type CustomPlaceInput,
} from '../places/custom-places.service';

@GeoAdminController()
export class GeoCustomPlacesController {
  constructor(private readonly customPlaces: CustomPlacesService) {}

  @Get('places')
  @ApiOperation({
    summary: 'List custom (BYO) places managed in this workspace',
  })
  @ApiQuery({ name: 'country', required: false })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async list(
    @Query('country') country?: string,
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const items = await this.customPlaces.listCustomPlaces({
      country,
      q,
      category,
      limit: limitRaw ? Number(limitRaw) : undefined,
    });
    return { data: items, meta: { count: items.length } };
  }

  @Post('places')
  @ApiOperation({
    summary: 'Upsert custom (BYO) places into the search index',
    description:
      'Idempotently inserts or updates up to 500 custom places (`source = CUSTOM`), preserved across OSM re-imports.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['country', 'items'],
      properties: {
        country: { type: 'string', example: 'ML' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            required: ['externalId', 'name', 'latitude', 'longitude'],
            properties: {
              externalId: { type: 'string', example: 'hub-bamako-01' },
              name: { type: 'string', example: 'Relais Colis Hamdallaye' },
              latitude: { type: 'number', example: 12.6392 },
              longitude: { type: 'number', example: -8.0028 },
              categorySlug: { type: 'string', example: 'boutique-kiosque' },
              address: { type: 'string' },
              phone: { type: 'string' },
              openingHours: { type: 'string', example: 'Mo-Sa 08:00-20:00' },
            },
          },
        },
      },
    },
  })
  upsert(@Body() body: { country?: string; items?: CustomPlaceInput[] }) {
    return this.customPlaces.upsertBatch(
      body?.country ?? '',
      body?.items ?? [],
    );
  }

  @Delete('places/:externalId')
  @ApiOperation({
    summary: 'Delete a custom (BYO) place by externalId',
  })
  remove(@Param('externalId') externalId: string) {
    return this.customPlaces.deleteByExternalId(externalId);
  }
}
