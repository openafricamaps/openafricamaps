import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PublicGeoService } from '../../public-geo.service';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { parseLatLng } from '../../coordinates';
import { GeoSearchService } from '../../geocoding/geo-search.service';
import { buildingAttribution } from '../../geo/buildings.query';
import { SUPPORTED_LANGUAGES } from '../../routing/instructions';
import { parseLanguage } from '../routing/routing-params';
import { parseFlag } from './query-flags';

@ApiTags('Public · Geocoding')
@Controller('geocode/reverse')
@PublicApiEndpoint()
@EndpointScope('geocode')
export class GeocodeReverseController {
  constructor(
    private readonly geo: PublicGeoService,
    private readonly search: GeoSearchService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Géocodage inverse — coordonnées vers lieu',
    description:
      'Le champ `resolution` indique si le résultat provient d’un polygone administratif (`POLYGON`) ou d’une approximation par proximité (`NEAREST`). `humanAddress` situe le point par rapport au repère le plus parlant à moins de 500 m.',
  })
  @ApiQuery({
    name: 'at',
    required: true,
    example: '12.6392,-8.0028',
    description: 'latitude,longitude',
  })
  @ApiQuery({
    name: 'detail',
    required: false,
    example: 'address',
    description:
      '`address` ajoute la rue et le numéro depuis le moteur d’adresses. Le rattachement administratif, lui, reste celui de OpenAfricaMaps.',
  })
  @ApiQuery({
    name: 'language',
    required: false,
    example: 'fr',
    description: `Langue de \`humanAddress\` : ${SUPPORTED_LANGUAGES.join(', ')}`,
  })
  @ApiQuery({
    name: 'includeBuilding',
    required: false,
    example: 'true',
    description:
      'Ajoute `building` : l’emprise du bâtiment sous le point, ou du plus proche à moins de 25 m. `null` si aucun, ou si les bâtiments du pays n’ont pas été importés.',
  })
  async reverse(
    @Query('at') at: string,
    @Query('detail') detail?: string,
    @Query('language') language?: string,
    @Query('includeBuilding') includeBuilding?: string,
  ) {
    const point = parseLatLng(at, 'at');
    const withBuilding = parseFlag(includeBuilding);
    const [place, building] = await Promise.all([
      this.geo.reverseGeocode(point, parseLanguage(language)),
      withBuilding ? this.geo.buildingAt(point) : null,
    ]);
    const data = withBuilding ? { ...place, building } : place;
    const attribution = buildingAttribution(building ? [building] : []);

    if (detail !== 'address') return { data, attribution };

    // L'ENRICHISSEMENT NE REMPLACE RIEN. `locality`, `breadcrumb` et
    // `resolution` continuent de venir de OpenAfricaMaps : c'est ce qui garantit qu'un
    // commerce enregistré depuis « Sébénikoro » ressorte sous « Sébénikoro ».
    // Le moteur externe n'apporte que ce que notre base ne contient pas — la
    // rue et le numéro. Inverser cet ordre réintroduirait l'incohérence que le
    // géocodage inverse a coûté cher à supprimer.
    const address = await this.search.streetDetail(point);
    return { data: { ...data, address }, attribution };
  }
}
