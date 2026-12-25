import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { parseLatLng } from '../../coordinates';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import { RoutingService } from '../../routing/routing.service';
import { parseMode } from './routing-params';
import { Feature } from '../../decorators/feature.decorator';
import { API } from '../../api-catalog';

@ApiTags(API.roads)
@Controller('routes/nearest')
@PublicApiEndpoint()
@Feature('nearest')
@EndpointScope('routing')
export class PublicNearestController {
  constructor(private readonly routing: RoutingService) {}

  @Get()
  @ApiOperation({
    summary: 'Snap coordinates to the nearest road segment',
  })
  @ApiQuery({ name: 'at', required: true, example: '12.6392,-8.0028' })
  @ApiQuery({ name: 'mode', required: false, example: 'driving' })
  @ApiQuery({ name: 'number', required: false, example: 1 })
  async nearest(@Query() query: Record<string, string>) {
    const point = parseLatLng(query.at, 'at');
    const mode = parseMode(query.mode);
    let number = 1;
    if (query.number !== undefined && query.number !== '') {
      number = Number(query.number);
      if (!Number.isInteger(number) || number < 1 || number > 10) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_PARAMETER,
          '`number` must be an integer between 1 and 10.',
          'number',
        );
      }
    }

    const { modeFallback, ...result } = await this.routing.nearest({
      point,
      mode,
      number,
    });
    return {
      data: result,
      meta: { count: result.points.length, modeFallback },
    };
  }
}
