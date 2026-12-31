import { NUMBER_SETTINGS } from '../../../settings/number-settings';
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { API } from '../../api-catalog';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { Feature } from '../../decorators/feature.decorator';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { RateLimitCost } from '../../decorators/rate-limit-cost.decorator';
import { OptimizeFleetDto } from '../../dto/optimize-fleet.dto';
import { FleetService } from '../../routing/fleet/fleet.service';
import { parseMode } from './routing-params';

const DEPOT = { latitude: 12.6392, longitude: -8.0028 };

@ApiTags(API.routeOptimization)
@Controller('routes/optimize/fleet')
@PublicApiEndpoint()
@Feature('routeOptimization')
@EndpointScope('routing')
@RateLimitCost(25)
export class PublicOptimizeFleetController {
  constructor(private readonly fleet: FleetService) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Share stops between several drivers',
    description: `Up to ${NUMBER_SETTINGS.OAM_MAX_FLEET_VEHICLES.fallback} vehicles and ${NUMBER_SETTINGS.OAM_MAX_FLEET_STOPS.fallback} stops. Decides who serves what and in which order, within the capacity of each vehicle, its working hours and the hours of each stop. A stop that fits nowhere is listed in \`unassigned\` with the reason. Travel times do not include live traffic; when the operator turned the rush hours on, each leg that starts within them is longer.`,
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['vehicles', 'stops'],
      properties: {
        vehicles: {
          type: 'array',
          items: { type: 'object' },
          example: [
            { id: 'awa', start: DEPOT, capacity: 10 },
            { id: 'moussa', start: DEPOT, capacity: 10, openEnd: true },
          ],
        },
        stops: {
          type: 'array',
          items: { type: 'object' },
          example: [
            {
              id: 'order-1',
              latitude: 12.65,
              longitude: -7.98,
              demand: 2,
              serviceSeconds: 180,
            },
            { id: 'order-2', latitude: 12.62, longitude: -8.01, demand: 1 },
          ],
        },
        mode: { type: 'string', example: 'motorcycle' },
        departureTime: { type: 'string', example: '2026-12-24T08:00:00Z' },
        balance: { type: 'boolean', example: false },
        geometry: { type: 'boolean', example: true },
      },
    },
  })
  async post(@Body() body: OptimizeFleetDto) {
    const { modeFallback, ...data } = await this.fleet.optimize(
      body,
      parseMode(body.mode),
    );
    return {
      data,
      meta: {
        stops: body.stops.length,
        vehicles: body.vehicles.length,
        modeFallback,
      },
    };
  }
}
