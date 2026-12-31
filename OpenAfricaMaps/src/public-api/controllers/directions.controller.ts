import { NUMBER_SETTINGS } from '../../settings/number-settings';
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RoutingService } from '../routing/routing.service';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import { EndpointScope } from '../decorators/endpoint-scope.decorator';
import { parseLatLng } from '../coordinates';
import {
  parseAvoid,
  parseDepartureTime,
  parseDirectionsMode,
  parseWaypoints,
} from '../routing/directions-request';
import { Feature } from '../decorators/feature.decorator';
import { API } from '../api-catalog';

/**
 * Itinéraires.
 *
 * DEUX FORMES, DÉLIBÉRÉMENT
 *
 * `GET` couvre le cas courant — deux points — et doit être testable depuis la
 * barre d'adresse d'un navigateur. C'est ce qui permet à un développeur de
 * vérifier l'API en dix secondes, sans écrire une ligne de code. Les grandes
 * plateformes imposent des formats bien plus lourds pour ce même cas.
 *
 * `POST` prend le relais dès qu'il y a des étapes intermédiaires, où une URL
 * deviendrait illisible et se heurterait aux limites de longueur.
 *
 * La validation du mode et des points vit dans `routing/directions-request.ts`.
 */
@ApiTags(API.directions)
@Controller('routes/directions')
@PublicApiEndpoint()
@Feature('routing')
@EndpointScope('routing')
export class PublicDirectionsController {
  constructor(private readonly routing: RoutingService) {}

  @Get()
  @ApiOperation({
    summary: 'Calculer un itinéraire entre deux points',
    description:
      "Les manœuvres sont NORMALISÉES : rond-points regroupés avec leur numéro de sortie, micro-segments absorbés, virages rapprochés combinés. Le texte des instructions reste au client, qui seul connaît la langue et le temps disponible.\n\nChaque manœuvre porte, quand le moteur les fournit : `bearingBefore`/`bearingAfter` (cap en degrés, 0 = nord — 0 est une valeur réelle, pas une absence), et `intersections` (les carrefours traversés en l'exécutant, avec `lanes` quand la voirie signale un marquage au sol). Absent plutôt que vide quand la donnée ne l'accompagne pas.\n\n`meta.modeFallback` est présent quand le moteur du mode demandé (moto, tricycle, camion) n'a pas répondu et que l'itinéraire est celui d'une voiture.",
  })
  @ApiQuery({
    name: 'from',
    required: true,
    example: '12.6392,-8.0028',
    description: 'latitude,longitude',
  })
  @ApiQuery({
    name: 'to',
    required: true,
    example: '12.6500,-7.9800',
    description: 'latitude,longitude',
  })
  @ApiQuery({ name: 'mode', required: false, example: 'driving' })
  @ApiQuery({ name: 'alternatives', required: false, example: false })
  @ApiQuery({
    name: 'avoid',
    required: false,
    example: 'tolls,unpaved',
    description:
      'Comma-separated features to avoid: tolls, ferries, highways, unpaved',
  })
  @ApiQuery({
    name: 'departure_time',
    required: false,
    example: '2026-11-19T08:00:00Z',
    description:
      'ISO 8601 departure timestamp for historical congestion profile',
  })
  async get(@Query() query: Record<string, string>) {
    const from = parseLatLng(query.from, 'from');
    const to = parseLatLng(query.to, 'to');
    const mode = parseDirectionsMode(query.mode);
    const alternatives = query.alternatives === 'true';
    const avoid = parseAvoid(query.avoid);
    const departureTime = parseDepartureTime(query.departure_time);

    const result = await this.routing.route({
      waypoints: [from, to],
      mode,
      alternatives,
      avoid,
      departureTime,
    });

    return {
      data: { routes: result.routes, engine: result.engine },
      meta: { modeFallback: result.modeFallback },
    };
  }

  @Post()
  @ApiOperation({
    summary: 'Calculer un itinéraire à étapes',
    description: `Jusqu'à ${NUMBER_SETTINGS.OAM_MAX_WAYPOINTS.fallback} points, sauf autre choix de l'exploitant (\`limits.waypoints\` de /v1/capabilities). Utiliser GET pour le cas simple à deux points.`,
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['waypoints'],
      properties: {
        waypoints: {
          type: 'array',
          minItems: 2,
          example: [
            { latitude: 12.6392, longitude: -8.0028 },
            { latitude: 12.65, longitude: -7.98 },
          ],
        },
        mode: { type: 'string', example: 'driving' },
        alternatives: { type: 'boolean', example: false },
        avoid: {
          type: 'array',
          items: { type: 'string' },
          example: ['tolls', 'unpaved'],
        },
        departure_time: {
          type: 'string',
          example: '2026-11-19T08:00:00Z',
        },
      },
    },
  })
  async post(
    @Body()
    body: {
      waypoints?: Array<{ latitude?: number; longitude?: number }>;
      mode?: string;
      alternatives?: boolean;
      avoid?: string[] | string;
      departure_time?: string;
    },
  ) {
    const waypoints = parseWaypoints(body?.waypoints);

    const result = await this.routing.route({
      waypoints,
      mode: parseDirectionsMode(body.mode),
      alternatives: body.alternatives === true,
      avoid: parseAvoid(body.avoid),
      departureTime: parseDepartureTime(body.departure_time),
    });

    // Le coût croît avec le nombre de segments à calculer.

    return {
      data: { routes: result.routes, engine: result.engine },
      meta: { modeFallback: result.modeFallback },
    };
  }
}
