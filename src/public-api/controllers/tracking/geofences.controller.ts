import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { GeofenceEventType } from '@prisma/client';
import {
  GeofenceService,
  type CreateGeofenceInput,
  type UpdateGeofenceInput,
} from '../../../tracking/geofence.service';
import { parseLatLng } from '../../coordinates';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';

@ApiTags('Public · Geofencing')
@Controller('geofences')
@PublicApiEndpoint()
@EndpointScope('tracking')
export class PublicGeofencesController {
  constructor(private readonly geofences: GeofenceService) {}

  @Get()
  @ApiOperation({ summary: 'List configured geofence polygons' })
  @ApiQuery({ name: 'active', required: false, enum: ['true', 'false'] })
  @ApiQuery({ name: 'tag', required: false })
  @ApiQuery({ name: 'bbox', required: false, example: '-8.1,12.5,-7.9,12.7' })
  @ApiQuery({ name: 'limit', required: false, example: '100' })
  async list(
    @Query('active') activeRaw?: string,
    @Query('tag') tag?: string,
    @Query('bbox') bboxRaw?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const active =
      activeRaw === undefined || activeRaw.trim() === ''
        ? undefined
        : activeRaw.trim().toLowerCase() === 'true'
          ? true
          : activeRaw.trim().toLowerCase() === 'false'
            ? false
            : (() => {
                throw PublicApiError.badRequest(
                  PublicErrorCode.INVALID_PARAMETER,
                  'Parameter "active" must be "true" or "false".',
                  'active',
                );
              })();

    const bbox = bboxRaw?.trim() ? parseBbox(bboxRaw) : undefined;
    const limit = parseLimit(limitRaw, 100, 200);
    const items = await this.geofences.list({
      active,
      tag: tag?.trim() || undefined,
      bbox,
      limit,
    });
    return { data: items, meta: { count: items.length } };
  }

  @Post()
  @ApiOperation({
    summary: 'Create a geofence polygon/multipolygon with optional webhook',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['name', 'geometry'],
      properties: {
        externalId: { type: 'string', example: 'zone-bamako-centre' },
        name: { type: 'string', example: 'Zone Livraison Bamako Centre' },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        active: { type: 'boolean', example: true },
        dwellSeconds: { type: 'number', example: 300 },
        webhookUrl: { type: 'string', example: 'https://ops.example.org/hooks/geofence' },
        webhookSecret: { type: 'string' },
        geometry: {
          type: 'object',
          description: 'GeoJSON Polygon or MultiPolygon',
        },
      },
    },
  })
  async create(@Body() body: CreateGeofenceInput) {
    const created = await this.geofences.create(body);
    return { data: created };
  }

  @Get('check')
  @ApiOperation({
    summary: 'Check which active geofences contain a point (lat,lng)',
  })
  @ApiQuery({ name: 'at', required: true, example: '12.6392,-8.0028' })
  @ApiQuery({ name: 'tags', required: false, example: 'delivery,warehouse' })
  async check(
    @Query('at') atRaw?: string,
    @Query('tags') tagsRaw?: string,
  ) {
    if (!atRaw || atRaw.trim() === '') {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        'Query parameter "at" (lat,lng) is required.',
        'at',
      );
    }
    const at = parseLatLng(atRaw, 'at');
    const tags = tagsRaw
      ? tagsRaw
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : undefined;
    const matches = await this.geofences.checkPoint(
      at.latitude,
      at.longitude,
      tags,
    );
    return {
      data: matches.map((gf) => ({
        id: gf.id,
        externalId: gf.externalId,
        name: gf.name,
        tags: gf.tags,
        dwellSeconds: gf.dwellSeconds,
      })),
      meta: { count: matches.length, at },
    };
  }

  @Get('events')
  @ApiOperation({
    summary: 'List ENTER / EXIT / DWELL geofence trigger events and webhook statuses',
  })
  @ApiQuery({ name: 'geofenceId', required: false })
  @ApiQuery({ name: 'assetExternalId', required: false })
  @ApiQuery({ name: 'eventType', required: false, enum: ['ENTER', 'EXIT', 'DWELL'] })
  @ApiQuery({ name: 'limit', required: false, example: '50' })
  async events(
    @Query('geofenceId') geofenceId?: string,
    @Query('assetExternalId') assetExternalId?: string,
    @Query('eventType') eventTypeRaw?: string,
    @Query('limit') limitRaw?: string,
  ) {
    let eventType: GeofenceEventType | undefined;
    if (eventTypeRaw && eventTypeRaw.trim() !== '') {
      const upper = eventTypeRaw.trim().toUpperCase();
      if (upper !== 'ENTER' && upper !== 'EXIT' && upper !== 'DWELL') {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_PARAMETER,
          'Parameter "eventType" must be ENTER, EXIT or DWELL.',
          'eventType',
        );
      }
      eventType = upper as GeofenceEventType;
    }
    const limit = parseLimit(limitRaw, 50, 200);
    const rows = await this.geofences.listEvents({
      geofenceId: geofenceId?.trim() || undefined,
      assetExternalId: assetExternalId?.trim() || undefined,
      eventType,
      limit,
    });
    return { data: rows, meta: { count: rows.length } };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a geofence by id or externalId' })
  async findOne(@Param('id') id: string) {
    return { data: await this.geofences.findOne(id) };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a geofence geometry, state or webhook' })
  async update(@Param('id') id: string, @Body() body: UpdateGeofenceInput) {
    return { data: await this.geofences.update(id, body) };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a geofence' })
  async remove(@Param('id') id: string) {
    return { data: await this.geofences.remove(id) };
  }
}

function parseBbox(raw: string): [number, number, number, number] {
  const parts = raw.split(',').map((s) => Number(s.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Parameter "bbox" must be formatted as w,s,e,n.',
      'bbox',
    );
  }
  const [w, s, e, n] = parts;
  if (w >= e || s >= n || w < -180 || e > 180 || s < -90 || n > 90) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Invalid bbox bounds.',
      'bbox',
    );
  }
  return [w, s, e, n];
}

function parseLimit(
  raw: string | undefined,
  fallback: number,
  max: number,
): number {
  if (!raw || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1 || n > max) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `Parameter "limit" must be between 1 and ${max}.`,
      'limit',
    );
  }
  return Math.round(n);
}
