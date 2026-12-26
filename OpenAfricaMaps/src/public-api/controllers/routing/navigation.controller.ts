import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';

import { parseLatLng } from '../../coordinates';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { SUPPORTED_LANGUAGES } from '../../routing/instructions';
import {
  parseAvoid,
  parseDepartureTime,
} from '../../routing/directions-request';
import { withInstructions } from '../../routing/route-instructions-enrich';
import { RoutingService } from '../../routing/routing.service';
import { parseLanguage, parseMode } from './routing-params';
import { Feature } from '../../decorators/feature.decorator';
import { API } from '../../api-catalog';

/**
 * Navigation — un itinéraire, avec ses instructions rédigées.
 *
 * LA DIFFÉRENCE AVEC `/directions` TIENT EN UN MOT : le texte. `/directions`
 * renvoie des manœuvres structurées et laisse la formulation au client, qui
 * seul connaît sa langue. Ici, la langue devient un paramètre explicite, et
 * l'API rend la phrase.
 *
 * Les deux endpoints existent parce que les deux besoins existent : un
 * développeur qui construit sa propre voix veut la structure, celui qui veut
 * faire parler son application ce soir veut la phrase.
 */
@ApiTags(API.navigation)
@Controller('routes/navigation')
@PublicApiEndpoint()
@Feature('navigation')
@EndpointScope('routing')
export class PublicNavigationController {
  constructor(private readonly routing: RoutingService) {}

  @Get()
  @ApiOperation({
    summary: 'Itinéraire avec instructions de navigation',
    description:
      'Chaque manœuvre porte `instruction` (à afficher) et `voiceInstruction` (à faire dire, volontairement plus brève). Les champs structurés de `/directions` restent présents à l’identique. Un virage sans nom de rue porte, si possible, un `landmark` : « tu tournes à droite après Pharmacie X ».',
  })
  @ApiQuery({ name: 'from', required: true, example: '12.6392,-8.0028' })
  @ApiQuery({ name: 'to', required: true, example: '12.6500,-7.9800' })
  @ApiQuery({ name: 'mode', required: false, example: 'driving' })
  @ApiQuery({
    name: 'language',
    required: false,
    example: 'fr',
    description: `Langues disponibles : ${SUPPORTED_LANGUAGES.join(', ')}`,
  })
  @ApiQuery({
    name: 'destination_name',
    required: false,
    example: 'Pharmacie du Point G',
    description: "Nommé dans l'annonce d'arrivée, quand il est fourni",
  })
  @ApiQuery({
    name: 'avoid',
    required: false,
    example: 'tolls,unpaved',
  })
  @ApiQuery({
    name: 'departure_time',
    required: false,
    example: '2026-11-23T08:00:00Z',
    description: 'ISO 8601 ; maintenant par défaut',
  })
  async get(@Query() query: Record<string, string>) {
    const from = parseLatLng(query.from, 'from');
    const to = parseLatLng(query.to, 'to');
    const mode = parseMode(query.mode);
    const language = parseLanguage(query.language);
    const avoid = parseAvoid(query.avoid);

    const result = await this.routing.navigate({
      waypoints: [from, to],
      mode,
      alternatives: false,
      avoid,
      departureTime: parseDepartureTime(query.departure_time),
    });

    return {
      data: withInstructions(result, language, query.destination_name?.trim()),
      meta: { modeFallback: result.modeFallback },
    };
  }
}
