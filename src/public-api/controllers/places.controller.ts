import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';
import { PublicPlacesService } from '../public-places.service';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import { EndpointScope } from '../decorators/endpoint-scope.decorator';
import { serializeCategory } from '../serializers/category.serializer';
import { normalizeLimit } from '../pagination';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import { PlacesAlongRouteDto } from '../dto/places-along-route.dto';
import { PlacesAggregateDto } from '../dto/places-aggregate.dto';
import { RateLimitCost } from '../decorators/rate-limit-cost.decorator';
import { parseAggregateZone } from '../places/place-aggregate.query';
import { parsePlacesListQuery } from '../places/place-list-request';
import { PLACE_SOURCES } from '../places/place-query.types';
import { API } from '../api-catalog';

/**
 * Lieux — la ressource centrale de l'API publique.
 *
 * UNE SEULE collection, des filtres composables. Il n'existe volontairement pas
 * d'endpoint `/nearby` ni `/search` séparé : ce sont les mêmes lieux, filtrés
 * autrement. Trois endpoints qui renvoient la même chose forcent le développeur
 * à choisir avant de comprendre, et triplent la surface à documenter. La
 * construction des paramètres de recherche vit dans `places/place-list-request.ts`.
 */
@ApiTags(API.places)
@Controller('places')
@PublicApiEndpoint()
@EndpointScope('places')
export class PublicPlacesController {
  constructor(private readonly places: PublicPlacesService) {}

  @Get()
  @ApiOperation({
    summary: 'Lister et rechercher des lieux',
    description:
      'Filtres composables. `near` trie par distance croissante ; sinon `q` trie par pertinence du nom ; sinon, le tri est stable par identifiant.',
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
    name: 'source',
    required: false,
    enum: PLACE_SOURCES,
    description: "`custom` : seulement les lieux ajoutés par l'administration",
  })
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
  @ApiQuery({ name: 'openNow', required: false, example: 'true' })
  @ApiQuery({
    name: 'cursor',
    required: false,
    description: 'Valeur `meta.nextCursor` de la page précédente',
  })
  async list(@Query() query: Record<string, string>) {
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

  @Post('along-route')
  @ApiOperation({
    summary: 'Search places along a route corridor',
    description:
      'Finds places within `bufferMeters` (default 300 m, max 5000 m) of a GeoJSON LineString.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['route'],
      properties: {
        route: {
          type: 'object',
          properties: {
            type: { type: 'string', example: 'LineString' },
            coordinates: {
              type: 'array',
              example: [
                [-8.0028, 12.6392],
                [-7.98, 12.65],
              ],
            },
          },
        },
        bufferMeters: { type: 'number', example: 300 },
        category: { type: 'string', example: 'station-service' },
        q: { type: 'string' },
        openNow: { type: 'boolean' },
        limit: { type: 'number', example: 20 },
      },
    },
  })
  async alongRoute(@Body() body: PlacesAlongRouteDto) {
    const rawCoords = body?.route?.coordinates;
    if (
      body?.route?.type !== 'LineString' ||
      !Array.isArray(rawCoords) ||
      rawCoords.length < 2 ||
      rawCoords.length > 1000
    ) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        '`route` must be a GeoJSON LineString with 2 to 1000 [lng, lat] points.',
        'route',
      );
    }

    const coordinates = rawCoords.map((pair, idx) => {
      if (
        !Array.isArray(pair) ||
        pair.length < 2 ||
        !Number.isFinite(Number(pair[0])) ||
        !Number.isFinite(Number(pair[1]))
      ) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_COORDINATES,
          `Invalid coordinate at route.coordinates[${idx}].`,
          'route',
        );
      }
      return [Number(pair[0]), Number(pair[1])] as [number, number];
    });

    const bufferMeters = Math.min(
      5000,
      Math.max(25, Number(body.bufferMeters) || 300),
    );
    const limit = normalizeLimit(
      body.limit !== undefined ? String(body.limit) : undefined,
    );

    const page = await this.places.listAlongRoute({
      coordinates,
      bufferMeters,
      categorySlug: body.category?.trim() || undefined,
      query: body.q?.trim() || undefined,
      openNow: body.openNow === true,
      limit,
    });

    return {
      data: page.places,
      meta: { count: page.places.length, limit, bufferMeters },
    };
  }

  @Post('aggregate')
  @HttpCode(200)
  @RateLimitCost(5)
  @ApiOperation({
    summary: 'Count places by category inside a zone',
    description:
      'Zone: a GeoJSON `polygon`, or a `center` with `radiusMeters` (default 5000, max 50000). Returns counts only, most frequent category first.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        center: {
          type: 'object',
          properties: {
            latitude: { type: 'number', example: 12.6392 },
            longitude: { type: 'number', example: -8.0028 },
          },
        },
        radiusMeters: { type: 'number', example: 2000 },
        polygon: {
          type: 'object',
          description: 'GeoJSON Polygon, 1000 points at most',
        },
        categories: {
          type: 'array',
          items: { type: 'string' },
          example: ['pharmacie', 'banque-transfert'],
        },
      },
    },
  })
  async aggregate(@Body() body: PlacesAggregateDto) {
    const zone = parseAggregateZone(body);
    return { data: await this.places.aggregate(zone, body.categories) };
  }

  @Get('categories')
  @ApiOperation({ summary: 'Lister les catégories de lieux' })
  async categories() {
    const rows = await this.places.categories();
    return { data: rows.map(serializeCategory), meta: { count: rows.length } };
  }

  @Get(':idOrSlug')
  @ApiOperation({ summary: 'Détail d’un lieu par identifiant ou slug' })
  async findOne(@Param('idOrSlug') idOrSlug: string) {
    const place = await this.places.findOne(idOrSlug);
    return { data: place };
  }
}
