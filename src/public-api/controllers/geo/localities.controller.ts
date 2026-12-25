import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PublicGeoService } from '../../public-geo.service';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { localityLimit } from './locality-limit';
import { Feature } from '../../decorators/feature.decorator';
import { API } from '../../api-catalog';

/**
 * Localités (villes, villages, quartiers) — distinctes des aires
 * administratives : une localité est un lieu habité nommé, qui peut
 * chevaucher plusieurs communes.
 */
@ApiTags(API.boundaries)
@Controller('regions/localities')
@PublicApiEndpoint()
@Feature('adminAreas')
@EndpointScope('geocode')
export class LocalitiesController {
  constructor(private readonly geo: PublicGeoService) {}

  @Get()
  @ApiOperation({
    summary: 'Rechercher des localités (villes, villages, quartiers)',
  })
  @ApiQuery({ name: 'country', required: false, example: 'ml' })
  @ApiQuery({ name: 'q', required: false, example: 'sogo' })
  @ApiQuery({ name: 'kind', required: false, example: 'NEIGHBOURHOOD' })
  @ApiQuery({ name: 'area', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({
    name: 'geometry',
    required: false,
    example: false,
    description:
      'Joint le polygone en GeoJSON. Coûteux : à réserver à un affichage cartographique.',
  })
  async localities(@Query() query: Record<string, string>) {
    const withGeometry = query.geometry === 'true';
    const limit = localityLimit(query.limit, withGeometry);

    const data = await this.geo.listLocalities({
      countryCode: query.country,
      query: query.q,
      kind: query.kind,
      areaId: query.area,
      limit,
      withGeometry,
    });
    return { data, meta: { count: data.length, limit } };
  }
}
