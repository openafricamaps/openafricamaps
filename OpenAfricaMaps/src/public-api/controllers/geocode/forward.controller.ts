import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { normalizeLimit } from '../../pagination';
import { parseOptionalLatLng } from '../../coordinates';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import {
  boundSearchQuery,
  MAX_SEARCH_QUERY_LENGTH,
} from '../../../common/utils/sql-like.util';
import { GeoSearchService } from '../../geocoding/geo-search.service';
import { parseFlag } from './query-flags';
import { API } from '../../api-catalog';

/**
 * Géocodage direct — nom vers coordonnées.
 *
 * DEUX SOURCES DERRIÈRE UNE SEULE RÉPONSE : l'index OpenAfricaMaps fait autorité sur le
 * découpage du territoire, le moteur d'adresses apporte les rues et les points
 * d'intérêt. Le champ `source` (`local` ou `osm`) dit d'où vient chaque
 * résultat — voir `GeoSearchService`.
 */
@ApiTags(API.geocoding)
@Controller('places/geocode')
@PublicApiEndpoint()
@EndpointScope('geocode')
export class GeocodeForwardController {
  constructor(private readonly search: GeoSearchService) {}

  @Get()
  @ApiOperation({
    summary: 'Géocodage direct — nom vers coordonnées',
    description:
      'Insensible aux accents et tolérant aux fautes de frappe : « segou » trouve « Ségou ». Les quartiers et communes connus de OpenAfricaMaps passent devant les adresses OpenStreetMap.',
  })
  @ApiQuery({ name: 'q', required: true, example: 'Badalabougou' })
  @ApiQuery({ name: 'country', required: false, example: 'ml' })
  @ApiQuery({ name: 'lang', required: false, example: 'en' })
  @ApiQuery({
    name: 'at',
    required: false,
    example: '12.6392,-8.0028',
    description: 'Position de l’utilisateur — privilégie les résultats proches',
  })
  @ApiQuery({
    name: 'worldwide',
    required: false,
    description: 'Lever la restriction pays du moteur d’adresses',
  })
  @ApiQuery({ name: 'limit', required: false })
  async forward(@Query() query: Record<string, string>) {
    if (!query.q) {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        '`q` est requis.',
        'q',
      );
    }
    if (query.q.trim().length > MAX_SEARCH_QUERY_LENGTH) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `\`q\` ne peut pas dépasser ${MAX_SEARCH_QUERY_LENGTH} caractères.`,
        'q',
      );
    }
    const limit = normalizeLimit(query.limit);
    const data = await this.search.geocode({
      query: boundSearchQuery(query.q),
      countryCode: query.country,
      lang: query.lang,
      limit,
      bias: parseOptionalLatLng(query.at, 'at'),
      worldwide: parseFlag(query.worldwide),
    });
    return { data, meta: { count: data.length, limit } };
  }
}
