import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { parseLatLng, parseOptionalLatLng } from '../coordinates';
import { EndpointScope } from '../decorators/endpoint-scope.decorator';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import { normalizeLimit } from '../pagination';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import { parseGtfsTimeSeconds } from '../../transit/gtfs.parser';
import { TransitService } from '../../transit/transit.service';

@ApiTags('Public · Transit')
@Controller('transit')
@PublicApiEndpoint()
@EndpointScope('transit')
export class PublicTransitController {
  constructor(private readonly transit: TransitService) {}

  @Get('stops')
  @ApiOperation({
    summary: 'Search nearby or named public transit stops (GTFS)',
  })
  @ApiQuery({ name: 'at', required: false, example: '14.671,-17.442' })
  @ApiQuery({ name: 'radius', required: false, example: 1000 })
  @ApiQuery({ name: 'q', required: false, example: 'Petersen' })
  @ApiQuery({ name: 'country', required: false, example: 'sn' })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  async stops(@Query() query: Record<string, string>) {
    const at = parseOptionalLatLng(query.at, 'at') ?? undefined;
    const q = query.q?.trim() || undefined;
    const countryCode = query.country?.trim() || undefined;
    if (!at && !q && !countryCode) {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        'Provide at least one filter: `at`, `q`, or `country`.',
      );
    }

    let radiusMeters = 1000;
    if (query.radius !== undefined && query.radius !== '') {
      const parsed = Number(query.radius);
      if (!Number.isFinite(parsed) || parsed < 50 || parsed > 10_000) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_PARAMETER,
          '`radius` must be between 50 and 10000 meters.',
          'radius',
        );
      }
      radiusMeters = parsed;
    }

    const limit = normalizeLimit(query.limit);
    const data = await this.transit.nearbyStops({
      at,
      radiusMeters,
      query: q,
      countryCode,
      limit,
    });
    return { data, meta: { count: data.length } };
  }

  @Get('routes')
  @ApiOperation({
    summary: 'List imported public transit lines (GTFS routes)',
  })
  @ApiQuery({ name: 'country', required: false, example: 'sn' })
  @ApiQuery({ name: 'type', required: false, example: 3 })
  @ApiQuery({ name: 'limit', required: false, example: 50 })
  async routes(@Query() query: Record<string, string>) {
    let routeType: number | undefined;
    if (query.type !== undefined && query.type !== '') {
      const parsed = Number(query.type);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 12) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_PARAMETER,
          '`type` must be a valid GTFS route_type integer (0..12).',
          'type',
        );
      }
      routeType = parsed;
    }
    const limit = query.limit ? normalizeLimit(query.limit) : 50;
    const data = await this.transit.listRoutes({
      countryCode: query.country?.trim() || undefined,
      routeType,
      limit,
    });
    return { data, meta: { count: data.length } };
  }

  @Get('plan')
  @ApiOperation({
    summary: 'Plan a direct or 1-transfer public transit trip',
  })
  @ApiQuery({ name: 'from', required: true, example: '14.671,-17.442' })
  @ApiQuery({ name: 'to', required: true, example: '14.666,-17.435' })
  @ApiQuery({ name: 'depart_at', required: false, example: '08:00:00' })
  @ApiQuery({ name: 'max_walk_meters', required: false, example: 800 })
  @ApiQuery({ name: 'limit', required: false, example: 5 })
  async plan(@Query() query: Record<string, string>) {
    const from = parseLatLng(query.from, 'from');
    const to = parseLatLng(query.to, 'to');
    const departAfterSeconds = parseDepartureSeconds(query.depart_at);

    let maxWalkMeters = 800;
    if (query.max_walk_meters !== undefined && query.max_walk_meters !== '') {
      const parsed = Number(query.max_walk_meters);
      if (!Number.isFinite(parsed) || parsed < 50 || parsed > 3000) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_PARAMETER,
          '`max_walk_meters` must be between 50 and 3000.',
          'max_walk_meters',
        );
      }
      maxWalkMeters = parsed;
    }

    const limit = query.limit ? Math.min(normalizeLimit(query.limit), 10) : 5;
    const itineraries = await this.transit.planTrip({
      from,
      to,
      departAfterSeconds,
      maxWalkMeters,
      limit,
    });
    return {
      data: itineraries,
      meta: { count: itineraries.length },
    };
  }
}

function parseDepartureSeconds(raw: string | undefined): number {
  if (!raw || raw.trim() === '') {
    const now = new Date();
    return (
      now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds()
    );
  }
  const trimmed = raw.trim();
  const normalized = /^\d{1,2}:[0-5]\d$/.test(trimmed)
    ? `${trimmed}:00`
    : trimmed;
  const gtfs = parseGtfsTimeSeconds(normalized);
  if (gtfs !== null) return gtfs;

  const parsedDate = new Date(trimmed);
  if (!Number.isNaN(parsedDate.getTime())) {
    return (
      parsedDate.getUTCHours() * 3600 +
      parsedDate.getUTCMinutes() * 60 +
      parsedDate.getUTCSeconds()
    );
  }

  throw PublicApiError.badRequest(
    PublicErrorCode.INVALID_PARAMETER,
    'Invalid `depart_at`: expected HH:MM, HH:MM:SS, or ISO 8601 timestamp.',
    'depart_at',
  );
}
