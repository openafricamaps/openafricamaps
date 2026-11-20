import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { parseLatLng } from '../coordinates';
import type { LatLng } from '../coordinates.types';
import { EndpointScope } from '../decorators/endpoint-scope.decorator';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import { RateLimitCost } from '../decorators/rate-limit-cost.decorator';
import { ElevationService } from '../elevation/elevation.service';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';

const MAX_LOCATIONS = 100;

@ApiTags('Public · Elevation')
@Controller('elevation')
@PublicApiEndpoint()
@EndpointScope('elevation')
export class PublicElevationController {
  constructor(private readonly elevation: ElevationService) {}

  @Get()
  @ApiOperation({
    summary: 'Query terrain elevation (meters) for one or multiple coordinates',
    description:
      'Decodes Terrarium DEM tiles (local or remote) or falls back to Open-Meteo when enabled.',
  })
  @ApiQuery({
    name: 'locations',
    required: true,
    example: '12.6392,-8.0028;12.6500,-7.9800',
    description: '1 to 100 lat,lng pairs separated by `;`.',
  })
  async lookup(@Query('locations') locationsRaw: string | undefined) {
    if (!locationsRaw || locationsRaw.trim() === '') {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        'Query parameter "locations" (lat,lng;...) is required.',
        'locations',
      );
    }
    const pairs = locationsRaw
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    if (pairs.length === 0 || pairs.length > MAX_LOCATIONS) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `Parameter "locations" must contain between 1 and ${MAX_LOCATIONS} points.`,
        'locations',
      );
    }
    const coords = pairs.map((p) => parseLatLng(p, 'locations'));
    const { points, source } = await this.elevation.elevations(coords);
    return {
      data: points,
      meta: { count: points.length, source },
    };
  }

  @Post('profile')
  @RateLimitCost(3)
  @ApiOperation({
    summary: 'Compute an elevation profile & slope summary along a path',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['path'],
      properties: {
        path: {
          type: 'array',
          items: {
            type: 'object',
            required: ['latitude', 'longitude'],
            properties: {
              latitude: { type: 'number', example: 12.6392 },
              longitude: { type: 'number', example: -8.0028 },
            },
          },
        },
        sampleDistanceMeters: { type: 'number', example: 100 },
      },
    },
  })
  async profile(
    @Body()
    body: {
      path?: Array<LatLng | readonly [number, number] | string>;
      sampleDistanceMeters?: number;
    },
  ) {
    if (!body || !Array.isArray(body.path) || body.path.length < 2) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        '"path" must contain at least 2 points.',
        'path',
      );
    }
    if (body.path.length > 500) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        '"path" cannot exceed 500 input vertices.',
        'path',
      );
    }

    const normalized: LatLng[] = body.path.map((entry, idx) =>
      coerceBodyPoint(entry, idx),
    );
    const spacing =
      body.sampleDistanceMeters === undefined
        ? 100
        : Number(body.sampleDistanceMeters);
    if (!Number.isFinite(spacing) || spacing < 5 || spacing > 50_000) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        '"sampleDistanceMeters" must be between 5 and 50000.',
        'sampleDistanceMeters',
      );
    }

    const result = await this.elevation.profile(normalized, spacing);
    return {
      data: result,
      meta: { count: result.points.length, source: result.source },
    };
  }
}

function coerceBodyPoint(
  entry: LatLng | readonly [number, number] | string,
  index: number,
): LatLng {
  if (typeof entry === 'string') {
    return parseLatLng(entry, `path[${index}]`);
  }
  if (Array.isArray(entry) && entry.length >= 2) {
    return parseLatLng(`${entry[0]},${entry[1]}`, `path[${index}]`);
  }
  if (
    entry &&
    typeof entry === 'object' &&
    'latitude' in entry &&
    'longitude' in entry
  ) {
    return parseLatLng(
      `${entry.latitude},${entry.longitude}`,
      `path[${index}]`,
    );
  }
  throw PublicApiError.badRequest(
    PublicErrorCode.INVALID_COORDINATES,
    `Invalid coordinate in path[${index}].`,
    'path',
  );
}
