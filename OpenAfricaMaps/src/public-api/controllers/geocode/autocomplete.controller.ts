import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { normalizeLimit } from '../../pagination';
import { parseOptionalLatLng } from '../../coordinates';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import {
  GeoSearchService,
  MIN_AUTOCOMPLETE_LENGTH,
} from '../../geocoding/geo-search.service';
import { parseFlag } from './query-flags';
import { API } from '../../api-catalog';

@ApiTags(API.places)
@Controller('places/autocomplete')
@PublicApiEndpoint()
@EndpointScope('geocode')
export class GeocodeAutocompleteController {
  constructor(private readonly search: GeoSearchService) {}

  @Get()
  @ApiOperation({
    summary: 'Autocomplétion — suggestions pendant la frappe',
    description:
      'Taillé pour être appelé à chaque pause de saisie. En deçà de trois caractères, la réponse est vide sans consulter le moteur. Prévoyez un anti-rebond côté client et annulez la requête précédente.',
  })
  @ApiQuery({ name: 'q', required: true, example: 'aci 2' })
  @ApiQuery({
    name: 'at',
    required: false,
    example: '12.6392,-8.0028',
    description: 'Position de l’utilisateur — privilégie les résultats proches',
  })
  @ApiQuery({ name: 'country', required: false, example: 'ml' })
  @ApiQuery({ name: 'lang', required: false, example: 'en' })
  @ApiQuery({ name: 'worldwide', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async autocomplete(@Query() query: Record<string, string>) {
    if (!query.q) {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        '`q` est requis.',
        'q',
      );
    }
    const limit = normalizeLimit(query.limit);
    const data = await this.search.autocomplete({
      query: query.q,
      countryCode: query.country,
      lang: query.lang,
      limit,
      bias: parseOptionalLatLng(query.at, 'at'),
      worldwide: parseFlag(query.worldwide),
    });
    return {
      data,
      meta: { count: data.length, limit, minLength: MIN_AUTOCOMPLETE_LENGTH },
    };
  }
}
