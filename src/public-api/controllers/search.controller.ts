import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';

import { GeoSearchService } from '../geocoding/geo-search.service';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import { EndpointScope } from '../decorators/endpoint-scope.decorator';
import type { PublicRequest } from '../guards/api-key.guard';
import { parseUnifiedSearchQuery } from '../search-request';

/**
 * Recherche unifiée — les lieux OpenAfricaMaps ET les adresses, en un appel.
 *
 * POURQUOI CET ENDPOINT EXISTE alors que `/places` refuse d'avoir un `/search`
 * jumeau. Le principe posé là-bas est juste : trois endpoints qui renvoient la
 * même chose filtrée autrement forcent le développeur à choisir avant de
 * comprendre. Ici, ce n'est pas le cas — cette route réunit DEUX JEUX DE
 * DONNÉES distincts, nos lieux et les adresses OpenStreetMap, que rien ne
 * permet d'obtenir ensemble autrement.
 *
 * Sans elle, chaque développeur qui construit une barre de recherche
 * réécrirait le même orchestrateur : deux appels, deux formats, une fusion
 * maison. C'est le travail que l'API doit absorber, pas déléguer.
 *
 * Les deux jeux restent SÉPARÉS dans la réponse (`places` et `addresses`) :
 * les mélanger imposerait un classement arbitraire entre un commerce vérifié
 * et une rue, alors que l'interface, elle, sait ce qu'elle veut mettre devant.
 * La construction des paramètres vit dans `search-request.ts`.
 */
@ApiTags('Public · Search')
@Controller('search')
@PublicApiEndpoint()
@EndpointScope('places')
export class PublicSearchController {
  constructor(private readonly geoSearch: GeoSearchService) {}

  @Get()
  @ApiOperation({
    summary: 'Rechercher des lieux et des adresses',
    description:
      'Une requête, deux sources. `places` vient de la base OpenAfricaMaps (commerces, services, lieux vérifiés) ; `addresses` du moteur de géocodage (rues, quartiers, points d’intérêt OpenStreetMap). Une panne du moteur externe ne vide jamais `places`.',
  })
  @ApiQuery({ name: 'q', required: true, example: 'pharmacie hamdallaye' })
  @ApiQuery({
    name: 'near',
    required: false,
    example: '12.6392,-8.0028',
    description:
      'latitude,longitude — trie les lieux par distance et privilégie les adresses proches',
  })
  @ApiQuery({
    name: 'radius',
    required: false,
    example: 5000,
    description: 'Mètres. Nécessite `near`',
  })
  @ApiQuery({ name: 'country', required: false, example: 'ml' })
  @ApiQuery({
    name: 'worldwide',
    required: false,
    description: 'Lever la restriction pays sur les adresses',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    example: 10,
    description: 'Appliqué à CHAQUE source',
  })
  async search(
    @Req() req: PublicRequest,
    @Query() query: Record<string, string>,
  ) {
    const params = parseUnifiedSearchQuery(query);
    const result = await this.geoSearch.search(params);

    return {
      data: result,
      meta: {
        limit: params.limit,
        counts: {
          places: result.places.length,
          addresses: result.addresses.length,
        },
      },
    };
  }
}
