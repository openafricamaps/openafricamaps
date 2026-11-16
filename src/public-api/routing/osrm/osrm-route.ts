import type { Logger } from '@nestjs/common';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import { dropFoldedAlternatives } from '../route-shape';
import type { RouteRequest, RouteResult } from '../routing.types';
import { enginesUnavailable, fetchFromMirrors } from './osrm-client';
import { toRoute } from './osrm-route.mapper';
import { PROFILE_BY_MODE } from './osrm.config';
import type { OsrmRoute } from './osrm.types';

/** Itinéraire(s) — service `/route` d'OSRM, alternatives repliées écartées. */
export async function osrmRoute(
  request: RouteRequest,
  baseUrls: string[],
  engine: string,
  logger: Logger,
): Promise<RouteResult> {
  const coords = request.waypoints
    .map((w) => `${w.longitude},${w.latitude}`)
    .join(';');
  const query = new URLSearchParams({
    overview: 'full',
    geometries: 'geojson',
    steps: 'true',
    alternatives: request.alternatives ? 'true' : 'false',
  });
  const profile = PROFILE_BY_MODE[request.mode];

  const outcome = await fetchFromMirrors(
    baseUrls,
    { service: 'route', profile, coords, query },
    (payload: { code?: string; routes?: OsrmRoute[] }): RouteResult => {
      if (payload.code === 'NoRoute' || !payload.routes?.length) {
        throw PublicApiError.unprocessable(
          PublicErrorCode.NO_ROUTE_FOUND,
          "Aucun itinéraire routier n'a pu être calculé entre ces points.",
        );
      }
      return {
        engine,
        // Une alternative qui se replie sur elle-meme se dessine comme une
        // impasse : aller et retour se superposent, et le client affiche un
        // trait qui s arrete en pleine carte. Voir `route-shape.ts`.
        routes: dropFoldedAlternatives(
          payload.routes.map((r) =>
            toRoute(r, request.mode, request.waypoints),
          ),
        ),
      };
    },
  );
  if (outcome.ok) return outcome.value;

  logger.error(
    `Tous les moteurs OSRM ont échoué: ${String(outcome.lastError)}`,
  );
  throw enginesUnavailable(
    "Le service de calcul d'itinéraires est temporairement indisponible.",
  );
}
