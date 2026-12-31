import {
  NUMBER_SETTINGS,
  numberSetting,
} from '../../../settings/number-settings';
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { RateLimitCost } from '../../decorators/rate-limit-cost.decorator';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import { parseDepartureTime } from '../../routing/directions-request';
import { RoutingService } from '../../routing/routing.service';
import type { RoutePoint } from '../../routing/routing.types';
import { checkBefore, parseBefore } from './optimize-order';
import { parseMode, parsePointList } from './routing-params';
import { Feature } from '../../decorators/feature.decorator';
import { API } from '../../api-catalog';

const TOUR_LIMIT = `Up to ${NUMBER_SETTINGS.OAM_MAX_TOUR_STOPS.fallback} waypoints, unless the operator chose another limit (\`limits.tourStops\` of /v1/capabilities).`;

const BEFORE_DESCRIPTION =
  'Stops that must come before others, as pairs of indices of `waypoints` counted from 0. `[1, 2]` puts waypoint 1 before waypoint 2: a parcel is picked up before it is delivered.';

@ApiTags(API.routeOptimization)
@Controller('routes/optimize')
@PublicApiEndpoint()
@Feature('routeOptimization')
@EndpointScope('routing')
@RateLimitCost(5)
export class PublicOptimizeController {
  constructor(private readonly routing: RoutingService) {}

  @Get()
  @ApiOperation({
    summary: 'Optimize stop order for a delivery / pickup tour (TSP)',
    description: `${TOUR_LIMIT} Separated by \`;\`.`,
  })
  @ApiQuery({
    name: 'waypoints',
    required: true,
    example: '12.6392,-8.0028;12.6500,-7.9800;12.6200,-8.0100',
  })
  @ApiQuery({ name: 'mode', required: false, example: 'motorcycle' })
  @ApiQuery({ name: 'roundtrip', required: false, example: 'true' })
  @ApiQuery({ name: 'source', required: false, enum: ['any', 'first'] })
  @ApiQuery({ name: 'destination', required: false, enum: ['any', 'last'] })
  @ApiQuery({
    name: 'before',
    required: false,
    example: '1,2',
    description: `${BEFORE_DESCRIPTION} Pairs are separated by \`;\`.`,
  })
  @ApiQuery({
    name: 'departure_time',
    required: false,
    example: '2026-11-19T08:00:00Z',
    description:
      'ISO 8601, now when omitted. Travel times are longer at rush hour when the operator turned that on.',
  })
  async get(@Query() query: Record<string, string>) {
    const waypoints = parsePointList(
      query.waypoints,
      'waypoints',
      numberSetting('OAM_MAX_TOUR_STOPS'),
    );
    return this.execute(waypoints, {
      mode: query.mode,
      roundtrip: query.roundtrip !== 'false',
      source: parseEndpointFlag(query.source, 'source', ['any', 'first']),
      destination: parseEndpointFlag(query.destination, 'destination', [
        'any',
        'last',
      ]),
      before: parseBefore(query.before, waypoints.length),
      departureTime: parseDepartureTime(query.departure_time),
    });
  }

  @Post()
  @ApiOperation({
    summary: 'Optimize stop order for a multi-stop tour (POST)',
    description: TOUR_LIMIT,
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['waypoints'],
      properties: {
        waypoints: {
          type: 'array',
          minItems: 2,
          example: [
            { latitude: 12.6392, longitude: -8.0028 },
            { latitude: 12.65, longitude: -7.98 },
            { latitude: 12.62, longitude: -8.01 },
          ],
        },
        mode: { type: 'string', example: 'motorcycle' },
        roundtrip: { type: 'boolean', example: true },
        source: { type: 'string', enum: ['any', 'first'] },
        destination: { type: 'string', enum: ['any', 'last'] },
        before: {
          type: 'array',
          description: BEFORE_DESCRIPTION,
          items: {
            type: 'array',
            minItems: 2,
            maxItems: 2,
            items: { type: 'integer', minimum: 0 },
          },
          example: [[1, 2]],
        },
        departure_time: { type: 'string', example: '2026-11-19T08:00:00Z' },
      },
    },
  })
  async post(
    @Body()
    body: {
      waypoints?: Array<{ latitude?: number; longitude?: number }>;
      mode?: string;
      roundtrip?: boolean;
      source?: string;
      destination?: string;
      before?: unknown;
      departure_time?: string;
    },
  ) {
    const raw = body?.waypoints;
    if (!Array.isArray(raw) || raw.length < 2) {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        '`waypoints` must contain at least two points.',
        'waypoints',
      );
    }
    const max = numberSetting('OAM_MAX_TOUR_STOPS');
    if (raw.length > max) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `\`waypoints\` is limited to ${max} points.`,
        'waypoints',
      );
    }

    const waypoints: RoutePoint[] = raw.map((pt, idx) => {
      const lat = Number(pt?.latitude);
      const lng = Number(pt?.longitude);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_COORDINATES,
          `Invalid waypoint at index ${idx}.`,
          'waypoints',
        );
      }
      return { latitude: lat, longitude: lng };
    });

    return this.execute(waypoints, {
      mode: body.mode,
      roundtrip: body.roundtrip !== false,
      source: parseEndpointFlag(body.source, 'source', ['any', 'first']),
      destination: parseEndpointFlag(body.destination, 'destination', [
        'any',
        'last',
      ]),
      before: parseBefore(body.before, waypoints.length),
      departureTime: parseDepartureTime(body.departure_time),
    });
  }

  private async execute(
    waypoints: RoutePoint[],
    opts: {
      mode?: string;
      roundtrip: boolean;
      source?: 'any' | 'first';
      destination?: 'any' | 'last';
      before?: Array<[number, number]>;
      departureTime?: Date;
    },
  ) {
    if (waypoints.length < 2) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        '`waypoints` must contain at least two points.',
        'waypoints',
      );
    }

    const request = { ...opts, waypoints, mode: parseMode(opts.mode) };
    checkBefore(request);
    const { modeFallback, ...result } = await this.routing.optimize(request);

    return {
      data: result,
      meta: {
        stops: waypoints.length,
        roundtrip: opts.roundtrip,
        modeFallback,
      },
    };
  }
}

function parseEndpointFlag<T extends string>(
  raw: string | undefined,
  field: string,
  allowed: readonly T[],
): T | undefined {
  if (!raw) return undefined;
  const val = raw.trim().toLowerCase() as T;
  if (!allowed.includes(val)) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`${field}\` must be one of: ${allowed.join(', ')}.`,
      field,
    );
  }
  return val;
}
