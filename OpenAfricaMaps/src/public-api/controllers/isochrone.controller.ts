import { NUMBER_SETTINGS } from '../../settings/number-settings';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';

import { parseDepartureTime } from '../routing/directions-request';
import { RoutingService } from '../routing/routing.service';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import { EndpointScope } from '../decorators/endpoint-scope.decorator';
import { RateLimitCost } from '../decorators/rate-limit-cost.decorator';
import { parseLatLng } from '../coordinates';
import {
  ISOCHRONE_MODES,
  MAX_CONTOURS,
  MIN_CONTOUR_MINUTES,
  parseContours,
  parseIsochroneMode,
} from '../routing/isochrone-request';
import { toIsochroneResponse } from '../routing/isochrone-response';
import { Feature } from '../decorators/feature.decorator';
import { API } from '../api-catalog';

/**
 * Isochrone — la zone atteignable en un temps donné.
 *
 * PORTÉE `directions:read` ET NON UNE PORTÉE PROPRE : c'est le même moteur, la
 * même donnée et la même nature de coût que `/directions` ou `/matrix`. Créer
 * `isochrone:read` obligerait à migrer toutes les clés existantes avant qu'une
 * seule puisse s'en servir, pour aucun gain de sécurité.
 *
 * PLUSIEURS CONTOURS EN UN SEUL APPEL, délibérément : ils partagent le même
 * calcul. Trois requêtes de un contour coûteraient trois fois le prix d'une
 * requête de trois contours — l'API rendrait alors le bon usage plus cher que
 * le mauvais. La validation des paramètres vit dans `routing/isochrone-request.ts`,
 * la mise en forme GeoJSON dans `routing/isochrone-response.ts`.
 */

@ApiTags(API.isochrone)
@Controller('routes/isochrone')
@PublicApiEndpoint()
@Feature('isochrone')
@EndpointScope('routing')
@RateLimitCost(5)
export class PublicIsochroneController {
  constructor(private readonly routing: RoutingService) {}

  @Get()
  @ApiOperation({
    summary: 'Zone atteignable en un temps donné',
    description: `Renvoie une \`FeatureCollection\` GeoJSON, un polygone par contour, triés par durée croissante. Jusqu'à ${MAX_CONTOURS} contours de ${MIN_CONTOUR_MINUTES} à ${NUMBER_SETTINGS.OAM_MAX_ISOCHRONE_MINUTES.fallback} minutes par requête. Le résultat est une APPROXIMATION : sa finesse est celle de la grille d'échantillonnage, et les enclaves internes ne sont pas creusées.`,
  })
  @ApiQuery({
    name: 'center',
    required: true,
    example: '12.6392,-8.0028',
    description: 'latitude,longitude',
  })
  @ApiQuery({
    name: 'contours',
    required: true,
    example: '5,10,15',
    description: `Durées en MINUTES, séparées par des virgules. ${MAX_CONTOURS} au maximum, de ${MIN_CONTOUR_MINUTES} à ${NUMBER_SETTINGS.OAM_MAX_ISOCHRONE_MINUTES.fallback}`,
  })
  @ApiQuery({
    name: 'mode',
    required: false,
    example: 'driving',
    description: ISOCHRONE_MODES.join(' · '),
  })
  @ApiQuery({
    name: 'departure_time',
    required: false,
    example: '2026-11-19T08:00:00Z',
    description:
      'ISO 8601, now when omitted. Travel times are longer at rush hour when the operator turned that on.',
  })
  async get(@Query() query: Record<string, string>) {
    const center = parseLatLng(query.center, 'center');
    const contourMinutes = parseContours(query.contours);
    const mode = parseIsochroneMode(query.mode);

    const result = await this.routing.isochrone({
      center,
      contourMinutes,
      mode,
      departureTime: parseDepartureTime(query.departure_time),
    });

    return toIsochroneResponse(result, center, mode, contourMinutes);
  }
}
