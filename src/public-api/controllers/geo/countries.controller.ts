import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicGeoService } from '../../public-geo.service';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { API } from '../../api-catalog';

/**
 * Pays couverts par OpenAfricaMaps. Voir `AreasController` pour leurs aires
 * administratives — un endpoint à part, `countries/:iso2/areas`, qui vit dans
 * la même classe pour partager le paramètre `:iso2`.
 */
@ApiTags(API.boundaries)
@Controller('regions/countries')
@PublicApiEndpoint()
@EndpointScope('geocode')
export class CountriesController {
  constructor(private readonly geo: PublicGeoService) {}

  @Get()
  @ApiOperation({
    summary: 'Lister les pays couverts',
    description:
      'Inclut les pays en préparation (`COMING_SOON`) : un développeur voit ce qui arrive sans consulter la documentation.',
  })
  async countries() {
    const data = await this.geo.listCountries();
    return { data, meta: { count: data.length } };
  }

  @Get(':iso2')
  @ApiOperation({
    summary:
      'Détail d’un pays, avec les libellés de ses niveaux administratifs',
  })
  async country(@Param('iso2') iso2: string) {
    return { data: await this.geo.findCountry(iso2) };
  }
}
