import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { API } from '../../api-catalog';
import { parseLatLng } from '../../coordinates';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import { PublicGeoService } from '../../public-geo.service';
import { SUPPORTED_LANGUAGES } from '../../routing/instructions';
import { parseLanguage } from '../routing/routing-params';

@ApiTags(API.timeZone)
@Controller('regions/timezone')
@PublicApiEndpoint()
@EndpointScope('geocode')
export class TimeZoneController {
  constructor(private readonly geo: PublicGeoService) {}

  @Get()
  @ApiOperation({
    summary: 'Time zone and local time of a place',
    description:
      'For the installed countries. One zone per country: the east of DR Congo is given Kinshasa time.',
  })
  @ApiQuery({
    name: 'at',
    required: true,
    example: '12.6392,-8.0028',
    description: 'latitude,longitude',
  })
  @ApiQuery({
    name: 'time',
    required: false,
    example: '2026-12-24T08:00:00Z',
    description: 'ISO 8601 moment; now when omitted',
  })
  @ApiQuery({
    name: 'language',
    required: false,
    example: 'fr',
    description: `Language of \`name\`: ${SUPPORTED_LANGUAGES.join(', ')}`,
  })
  async get(@Query() query: Record<string, string>) {
    const time = query.time ? new Date(query.time) : new Date();
    if (Number.isNaN(time.getTime())) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        '`time` must be an ISO 8601 date, e.g. 2026-12-24T08:00:00Z.',
        'time',
      );
    }
    return {
      data: await this.geo.timeZone(
        parseLatLng(query.at, 'at'),
        time,
        parseLanguage(query.language),
      ),
    };
  }
}
