import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';
import { PublicPlacesService } from '../public-places.service';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import { serializeCategory } from '../serializers/category.serializer';
import type { PublicRequest } from '../guards/api-key.guard';
import { parsePlacesListQuery } from '../places/place-list-request';

/**
 * Lieux — la ressource centrale de l'API publique.
 *
 * UNE SEULE collection, des filtres composables. Il n'existe volontairement pas
 * d'endpoint `/nearby` ni `/search` séparé : ce sont les mêmes lieux, filtrés
 * autrement. Trois endpoints qui renvoient la même chose forcent le développeur
 * à choisir avant de comprendre, et triplent la surface à documenter. La
 * construction des paramètres de recherche vit dans `places/place-list-request.ts`.
 */
@ApiTags('Public · Places')
@Controller('places')
@PublicApiEndpoint()
export class PublicPlacesController {
  constructor(private readonly places: PublicPlacesService) {}

  @Get()
  @ApiOperation({
    summary: 'Lister et rechercher des lieux',
    description:
      'Filtres composables. `near` trie par distance croissante ; sans lui, le tri est stable par identifiant.',
  })
  @ApiQuery({
    name: 'country',
    required: false,
    example: 'ml',
    description: 'Code ISO 3166-1 alpha-2',
  })
  @ApiQuery({
    name: 'area',
    required: false,
    description: 'Aire administrative ET toutes ses descendantes',
  })
  @ApiQuery({ name: 'locality', required: false })
  @ApiQuery({ name: 'category', required: false, example: 'pharmacie' })
  @ApiQuery({
    name: 'q',
    required: false,
    description: 'Recherche textuelle insensible aux accents',
  })
  @ApiQuery({
    name: 'near',
    required: false,
    example: '12.6392,-8.0028',
    description: 'latitude,longitude',
  })
  @ApiQuery({
    name: 'radius',
    required: false,
    example: 2000,
    description: 'Mètres (max 50000)',
  })
  @ApiQuery({
    name: 'bbox',
    required: false,
    example: '-8.1,12.55,-7.9,12.7',
    description: 'ouest,sud,est,nord',
  })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({
    name: 'cursor',
    required: false,
    description: 'Valeur `meta.nextCursor` de la page précédente',
  })
  async list(
    @Req() req: PublicRequest,
    @Query() query: Record<string, string>,
  ) {
    const params = parsePlacesListQuery(query);
    const page = await this.places.list(params);

    return {
      data: page.places,
      meta: {
        count: page.places.length,
        limit: params.limit,
        nextCursor: page.nextCursor,
      },
    };
  }

  @Get('categories')
  @ApiOperation({ summary: 'Lister les catégories de lieux' })
  async categories() {
    const rows = await this.places.categories();
    return { data: rows.map(serializeCategory), meta: { count: rows.length } };
  }

  @Get(':idOrSlug')
  @ApiOperation({ summary: 'Détail d’un lieu par identifiant ou slug' })
  async findOne(
    @Req() req: PublicRequest,
    @Param('idOrSlug') idOrSlug: string,
  ) {
    const place = await this.places.findOne(idOrSlug);
    return { data: place };
  }
}
