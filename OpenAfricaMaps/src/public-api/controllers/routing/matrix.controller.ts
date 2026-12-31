import {
  NUMBER_SETTINGS,
  numberSetting,
} from '../../../settings/number-settings';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';

import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { RateLimitCost } from '../../decorators/rate-limit-cost.decorator';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import { parseDepartureTime } from '../../routing/directions-request';
import { RoutingService } from '../../routing/routing.service';
import { parseMode, parsePointList } from './routing-params';
import { Feature } from '../../decorators/feature.decorator';
import { API } from '../../api-catalog';

/**
 * Matrice des distances et durées.
 *
 * L'APPEL LE PLUS COÛTEUX DE L'API : une matrice 10 × 10 vaut cent
 * itinéraires. D'où les plafonds, et d'où `billableUnits` compté en cellules —
 * facturer une matrice comme une requête simple rendrait l'offre intenable dès
 * le premier client sérieux.
 */
@ApiTags(API.distanceMatrix)
@Controller('routes/matrix')
@PublicApiEndpoint()
@Feature('matrix')
@EndpointScope('routing')
@RateLimitCost(5)
export class PublicMatrixController {
  constructor(private readonly routing: RoutingService) {}

  @Get()
  @ApiOperation({
    summary: 'Distances et durées entre plusieurs points',
    description: `Jusqu'à ${NUMBER_SETTINGS.OAM_MAX_MATRIX_SIDE.fallback} points par côté et ${NUMBER_SETTINGS.OAM_MAX_MATRIX_CELLS.fallback} cellules au total, sauf autre choix de l'exploitant (\`limits\` de /v1/capabilities). Sans \`destinations\`, la matrice est calculée de \`origins\` vers lui-même.`,
  })
  @ApiQuery({
    name: 'origins',
    required: true,
    example: '12.6392,-8.0028;12.6500,-7.9800',
    description: 'Points séparés par `;`',
  })
  @ApiQuery({
    name: 'destinations',
    required: false,
    example: '12.6100,-8.0500',
    description: 'Défaut : identique à `origins`',
  })
  @ApiQuery({ name: 'mode', required: false, example: 'driving' })
  @ApiQuery({
    name: 'departure_time',
    required: false,
    example: '2026-11-19T08:00:00Z',
    description:
      'ISO 8601, now when omitted. Travel times are longer at rush hour when the operator turned that on.',
  })
  async get(@Query() query: Record<string, string>) {
    const side = numberSetting('OAM_MAX_MATRIX_SIDE');
    const origins = parsePointList(query.origins, 'origins', side);
    const destinations = query.destinations
      ? parsePointList(query.destinations, 'destinations', side)
      : origins;

    const cells = origins.length * destinations.length;
    const max = numberSetting('OAM_MAX_MATRIX_CELLS');
    if (cells > max) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `Cette matrice demande ${cells} cellules, au-delà de la limite de ${max}. Réduisez le nombre de points ou découpez la requête.`,
        'origins',
      );
    }

    const mode = parseMode(query.mode);
    const result = await this.routing.matrix({
      origins,
      destinations,
      mode,
      departureTime: parseDepartureTime(query.departure_time),
    });

    // Le coût réel est le nombre de cellules calculées, pas le nombre d'appels.

    return {
      data: {
        mode,
        origins,
        destinations,
        durations: result.durations,
        distances: result.distances,
        engine: result.engine,
      },
      meta: { cells, modeFallback: result.modeFallback },
    };
  }
}
