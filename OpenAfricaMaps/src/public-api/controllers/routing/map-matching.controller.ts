import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';

import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import { RoutingService } from '../../routing/routing.service';
import type { MapMatchPoint } from '../../routing/routing-operations.types';
import type { TransportMode } from '../../routing/routing.types';
import {
  MAP_MATCH_BODY_SCHEMA,
  parseMatchPath,
  type MapMatchBody,
} from './map-match-body';
import { MAX_MATCH_POINTS, parseMode, parsePointList } from './routing-params';
import { Feature } from '../../decorators/feature.decorator';
import { API } from '../../api-catalog';

/**
 * Recalage d'une trace GPS sur le réseau routier.
 *
 * `POST` uniquement pour le cas général : une trace de cinquante points ne
 * tient pas dans une URL. `GET` reste offert pour quelques points, afin qu'on
 * puisse essayer l'endpoint depuis une barre d'adresse — la même règle que
 * `/directions`.
 */
@ApiTags(API.roads)
@Controller('routes/map-matching')
@PublicApiEndpoint()
@Feature('mapMatching')
@EndpointScope('routing')
export class PublicMapMatchingController {
  constructor(private readonly routing: RoutingService) {}

  @Get()
  @ApiOperation({
    summary: 'Recaler une trace GPS sur le réseau — forme courte',
    description: `Jusqu'à ${MAX_MATCH_POINTS} points. Utiliser POST pour transmettre des horodatages ou une précision par point.`,
  })
  @ApiQuery({
    name: 'path',
    required: true,
    example: '12.6392,-8.0028;12.6395,-8.0031;12.6399,-8.0035',
    description: 'Points dans l’ordre du parcours, séparés par `;`',
  })
  @ApiQuery({ name: 'mode', required: false, example: 'driving' })
  async get(@Query() query: Record<string, string>) {
    const path = parsePointList(query.path, 'path', MAX_MATCH_POINTS);
    return this.run(path, parseMode(query.mode));
  }

  @Post()
  @ApiOperation({
    summary: 'Recaler une trace GPS sur le réseau',
    description:
      'Les horodatages (`timestamp`, heure UNIX en secondes, dans l’ordre du parcours), quand ils sont fournis, permettent au moteur d’écarter les sauts impossibles — le recalage y gagne nettement. Un seul point par seconde est recalé : `meta.matched`, comparé à `meta.submitted`, dit combien de points ont été écartés, et `sourceIndex` lesquels ont été gardés.',
  })
  @ApiBody({ schema: MAP_MATCH_BODY_SCHEMA })
  async post(
    @Body()
    body: MapMatchBody,
  ) {
    const path = parseMatchPath(body?.path);
    return this.run(path, parseMode(body.mode));
  }

  private async run(path: MapMatchPoint[], mode: TransportMode) {
    if (path.length < 2) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        '`path` doit contenir au moins deux points.',
        'path',
      );
    }

    const { modeFallback, ...result } = await this.routing.match({
      path,
      mode,
    });

    // Le coût suit la longueur de la trace : dix points ne valent pas cent.

    return {
      data: result,
      meta: {
        submitted: path.length,
        matched: result.points.length,
        // Un écart entre les deux signale des points écartés par le moteur.
        confidence: result.confidence,
        modeFallback,
      },
    };
  }
}
