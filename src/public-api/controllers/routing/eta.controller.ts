import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';

import { parseLatLng } from '../../coordinates';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import { parseAvoid } from '../../routing/directions-request';
import { RoutingService } from '../../routing/routing.service';
import { parseMode } from './routing-params';
import { Feature } from '../../decorators/feature.decorator';
import { API } from '../../api-catalog';

/**
 * Heure d'arrivée estimée.
 *
 * CE QUE CET ENDPOINT NE FAIT PAS : tenir compte du trafic. OpenAfricaMaps n'a pas de
 * données de circulation en temps réel, et l'ETA est donc l'heure de départ
 * plus la durée du trajet — durée déjà corrigée pour les vitesses réelles
 * d'Afrique de l'Ouest, ce qui vaut mieux qu'un modèle européen. Le champ
 * `trafficAware` le dit explicitement dans chaque réponse : un développeur ne
 * doit jamais avoir à deviner ce qu'une estimation vaut.
 */
@ApiTags(API.directions)
@Controller('routes/eta')
@PublicApiEndpoint()
@Feature('eta')
@EndpointScope('routing')
export class PublicEtaController {
  constructor(private readonly routing: RoutingService) {}

  @Get()
  @ApiOperation({
    summary: "Estimer l'heure d'arrivée",
    description:
      "Renvoie la durée, la distance et l'heure d'arrivée. Sans `depart_at`, le départ est maintenant.",
  })
  @ApiQuery({ name: 'from', required: true, example: '12.6392,-8.0028' })
  @ApiQuery({ name: 'to', required: true, example: '12.6500,-7.9800' })
  @ApiQuery({ name: 'mode', required: false, example: 'driving' })
  @ApiQuery({ name: 'avoid', required: false, example: 'tolls,unpaved' })
  @ApiQuery({
    name: 'depart_at',
    required: false,
    example: '2026-09-07T08:30:00Z',
    description: 'Date ISO 8601. Défaut : maintenant.',
  })
  async get(@Query() query: Record<string, string>) {
    const from = parseLatLng(query.from, 'from');
    const to = parseLatLng(query.to, 'to');
    const mode = parseMode(query.mode);
    const avoid = parseAvoid(query.avoid);

    let departAt = new Date();
    if (query.depart_at) {
      const parsed = new Date(query.depart_at);
      if (Number.isNaN(parsed.getTime())) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_PARAMETER,
          '`depart_at` doit être une date ISO 8601.',
          'depart_at',
        );
      }
      departAt = parsed;
    }

    const result = await this.routing.route({
      waypoints: [from, to],
      mode,
      alternatives: false,
      avoid,
      departureTime: departAt,
    });

    const route = result.routes[0];
    const arriveAt = new Date(
      departAt.getTime() + route.durationSeconds * 1000,
    );

    return {
      data: {
        mode,
        distanceMeters: route.distanceMeters,
        durationSeconds: route.durationSeconds,
        departAt: departAt.toISOString(),
        arriveAt: arriveAt.toISOString(),
        // Dit explicitement ce que vaut l'estimation, plutôt que de laisser
        // croire à une prise en compte du trafic.
        trafficAware: false,
        engine: result.engine,
      },
      meta: { modeFallback: result.modeFallback },
    };
  }
}
