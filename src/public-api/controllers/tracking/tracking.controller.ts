import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Sse,
  type MessageEvent,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Observable } from 'rxjs';
import {
  TrackingService,
  type RecordPositionInput,
} from '../../../tracking/tracking.service';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { RateLimitCost } from '../../decorators/rate-limit-cost.decorator';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';

@ApiTags('Public · Tracking')
@Controller('tracking')
@PublicApiEndpoint()
@EndpointScope('tracking')
export class PublicTrackingController {
  constructor(private readonly tracking: TrackingService) {}

  @Post('positions')
  @RateLimitCost(2)
  @ApiOperation({
    summary: 'Ingest real-time fleet GPS positions and evaluate geofence triggers',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['positions'],
      properties: {
        positions: {
          type: 'array',
          items: {
            type: 'object',
            required: ['externalId', 'latitude', 'longitude'],
            properties: {
              externalId: { type: 'string', example: 'moto-042' },
              name: { type: 'string', example: 'Moussa Diarra' },
              kind: { type: 'string', example: 'motorcycle' },
              latitude: { type: 'number', example: 12.6392 },
              longitude: { type: 'number', example: -8.0028 },
              speedMps: { type: 'number', example: 8.4 },
              heading: { type: 'number', example: 135 },
              accuracyMeters: { type: 'number', example: 5 },
            },
          },
        },
      },
    },
  })
  async ingest(@Body() body: { positions?: RecordPositionInput[] }) {
    const items = await this.tracking.recordPositions(body?.positions ?? []);
    return { data: items, meta: { count: items.length } };
  }

  @Get('assets')
  @ApiOperation({ summary: 'List latest positions of tracked fleet assets' })
  @ApiQuery({ name: 'externalId', required: false })
  @ApiQuery({ name: 'kind', required: false })
  @ApiQuery({ name: 'insideGeofenceId', required: false })
  @ApiQuery({ name: 'limit', required: false, example: '100' })
  async listAssets(
    @Query('externalId') externalId?: string,
    @Query('kind') kind?: string,
    @Query('insideGeofenceId') insideGeofenceId?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const limit = parseBoundedInt(limitRaw, 100, 1, 200, 'limit');
    const assets = await this.tracking.listAssets({
      externalId: externalId?.trim() || undefined,
      kind: kind?.trim() || undefined,
      insideGeofenceId: insideGeofenceId?.trim() || undefined,
      limit,
    });
    return { data: assets, meta: { count: assets.length } };
  }

  @Get('assets/:externalId/history')
  @ApiOperation({ summary: 'Get recorded position trail for a tracked asset' })
  @ApiQuery({ name: 'since', required: false })
  @ApiQuery({ name: 'until', required: false })
  @ApiQuery({ name: 'limit', required: false, example: '200' })
  async history(
    @Param('externalId') externalId: string,
    @Query('since') sinceRaw?: string,
    @Query('until') untilRaw?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const since = sinceRaw ? parseDateParam(sinceRaw, 'since') : undefined;
    const until = untilRaw ? parseDateParam(untilRaw, 'until') : undefined;
    const limit = parseBoundedInt(limitRaw, 200, 1, 1_000, 'limit');
    const result = await this.tracking.getAssetHistory(externalId, {
      since,
      until,
      limit,
    });
    return { data: result, meta: { count: result.positions.length } };
  }

  @Sse('stream')
  @ApiOperation({
    summary: 'Live Server-Sent Events stream of positions & geofence triggers',
  })
  @ApiQuery({ name: 'assetExternalId', required: false })
  @ApiQuery({ name: 'geofenceId', required: false })
  stream(
    @Query('assetExternalId') assetExternalId?: string,
    @Query('geofenceId') geofenceId?: string,
  ): Observable<MessageEvent> {
    return this.tracking.stream$({
      assetExternalId: assetExternalId?.trim() || undefined,
      geofenceId: geofenceId?.trim() || undefined,
    });
  }
}

function parseBoundedInt(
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

function parseDateParam(raw: string, field: string): Date {
  const dt = new Date(raw.trim());
  if (Number.isNaN(dt.getTime())) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `Parameter "${field}" must be a valid ISO-8601 timestamp.`,
      field,
    );
  }
  return dt;
}
