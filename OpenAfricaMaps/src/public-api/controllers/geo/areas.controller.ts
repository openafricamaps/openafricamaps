import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PublicGeoService } from '../../public-geo.service';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { normalizeLimit } from '../../pagination';
import { parseAreaLevel } from './area-level';
import { Feature } from '../../decorators/feature.decorator';
import { API } from '../../api-catalog';

/**
 * Aires administratives.
 *
 * Le chemin ne contient JAMAIS un nom de niveau administratif : pas de
 * `/communes`, et `regions` y est la famille d'API, pas un niveau. Ces noms varient d'un pays à l'autre — région
 * au Mali, département au Bénin — et les inscrire dans l'URL rendrait l'API
 * spécifique à un pays. On expose `/areas?level=`, et le libellé voyage dans la
 * réponse (`localType`, et `levelLabels` sur le pays).
 */
@ApiTags(API.boundaries)
@Controller('regions')
@PublicApiEndpoint()
@Feature('adminAreas')
@EndpointScope('geocode')
export class AreasController {
  constructor(private readonly geo: PublicGeoService) {}

  @Get('countries/:iso2/areas')
  @ApiOperation({
    summary: 'Aires administratives d’un pays',
    description:
      'Remplace à lui seul les cinq endpoints typés de l’API interne (régions, districts, villes, communes, quartiers).',
  })
  @ApiQuery({
    name: 'level',
    required: false,
    example: 1,
    description: '1 à 4 (ADM1 à ADM4)',
  })
  @ApiQuery({
    name: 'parent',
    required: false,
    description: 'Identifiant de l’aire parente',
  })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async areas(
    @Param('iso2') iso2: string,
    @Query() query: Record<string, string>,
  ) {
    const data = await this.geo.listAreas({
      countryCode: iso2,
      level: parseAreaLevel(query.level),
      parentId: query.parent,
      query: query.q,
      limit: normalizeLimit(query.limit),
    });
    return { data, meta: { count: data.length } };
  }

  @Get('areas/:idOrSlug')
  @ApiOperation({
    summary: 'Détail d’une aire, avec son fil d’Ariane complet',
    description:
      'Le fil d’Ariane est un TABLEAU et non des clés fixes : c’est ce qui permet à une seule forme de réponse de servir des pays de profondeurs administratives différentes.',
  })
  async area(@Param('idOrSlug') idOrSlug: string) {
    return { data: await this.geo.findArea(idOrSlug) };
  }
}
