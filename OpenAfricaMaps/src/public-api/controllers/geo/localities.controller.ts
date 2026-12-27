import { Controller, Get, Param, Query } from '@nestjs/common';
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
    description:
      'Avec `q`, le nom exact vient en tête, puis les noms qui commencent par ce texte, ceux qui le contiennent et ceux qui lui ressemblent. Sans `q`, la liste est alphabétique.',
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
      'Joint le polygone en GeoJSON, et ne garde que les localités qui en ont un. Coûteux : à réserver à un affichage cartographique.',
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

  @Get(':id')
  @ApiOperation({
    summary: 'Détail d’une localité, avec son contour s’il est demandé',
    description:
      'L’identifiant est celui que rendent la liste et le géocodage inverse. Un `slug` n’est pas accepté : il n’est unique que dans un pays.',
  })
  @ApiQuery({
    name: 'geometry',
    required: false,
    example: false,
    description:
      'Joint le polygone en GeoJSON. `boundary` vaut `null` quand la localité n’a pas de contour connu.',
  })
  async locality(
    @Param('id') id: string,
    @Query('geometry') geometry?: string,
  ) {
    return { data: await this.geo.findLocality(id, geometry === 'true') };
  }
}
