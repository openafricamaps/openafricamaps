import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { API } from '../../api-catalog';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { Feature } from '../../decorators/feature.decorator';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { RateLimitCost } from '../../decorators/rate-limit-cost.decorator';
import {
  GeofenceDto,
  MAX_GEOFENCE_POINTS,
  MAX_GEOFENCE_ZONES,
} from '../../dto/geofence.dto';
import { PublicGeoService } from '../../public-geo.service';

@ApiTags(API.geofencing)
@Controller('regions/geofence')
@PublicApiEndpoint()
@Feature('geofencing')
@EndpointScope('geocode')
@RateLimitCost(5)
export class GeofenceController {
  constructor(private readonly geo: PublicGeoService) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Tell which zones contain each point',
    description: `Up to ${MAX_GEOFENCE_POINTS} points and ${MAX_GEOFENCE_ZONES} zones. A zone is an administrative \`area\` (id or slug), a GeoJSON \`polygon\`, or a \`center\` with \`radiusMeters\`. A point outside every zone gets the nearest one and the distance to its edge. Nothing is stored.`,
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['points', 'zones'],
      properties: {
        points: {
          type: 'array',
          maxItems: MAX_GEOFENCE_POINTS,
          items: { type: 'object' },
          example: [{ id: 'order-1', latitude: 12.6392, longitude: -8.0028 }],
        },
        zones: {
          type: 'array',
          maxItems: MAX_GEOFENCE_ZONES,
          items: { type: 'object' },
          example: [
            {
              id: 'centre',
              center: { latitude: 12.6459, longitude: -7.9923 },
              radiusMeters: 3000,
            },
          ],
        },
      },
    },
  })
  async check(@Body() body: GeofenceDto) {
    const data = await this.geo.geofence(body);
    return {
      data,
      meta: {
        points: data.length,
        zones: body.zones.length,
        outside: data.filter(({ inside }) => inside.length === 0).length,
      },
    };
  }
}
