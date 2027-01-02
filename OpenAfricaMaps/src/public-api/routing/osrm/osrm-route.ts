import type { Logger } from '@nestjs/common';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import { dropFoldedAlternatives } from '../route-shape';
import { congestionMultiplier } from '../traffic-profile';
import type { AvoidFeature, RouteRequest, RouteResult } from '../routing.types';
import { enginesUnavailable, fetchFromMirrors } from './osrm-client';
import { toRoute } from './osrm-route.mapper';
import {
  ENGINE,
  MAX_ROAD_DISTANCE_METERS,
  modeFallbackFor,
  PROFILE_BY_MODE,
  roadRadiuses,
} from './osrm.config';
import type { OsrmRoute } from './osrm.types';

const OSRM_EXCLUDE_BY_AVOID: Record<AvoidFeature, string> = {
  tolls: 'toll',
  ferries: 'ferry',
  highways: 'motorway',
  unpaved: 'unpaved',
};

/** Itinéraire(s) — service `/route` d'OSRM, alternatives repliées écartées. */
export async function osrmRoute(
  request: RouteRequest,
  baseUrls: string[],
  logger: Logger,
): Promise<RouteResult> {
  if (baseUrls.length === 0) {
    throw enginesUnavailable(
      `No routing engine configured for mode "${request.mode}".`,
    );
  }
  const coords = request.waypoints
    .map((w) => `${w.longitude},${w.latitude}`)
    .join(';');
  const query = new URLSearchParams({
    overview: 'full',
    geometries: 'geojson',
    steps: 'true',
    alternatives: request.alternatives ? 'true' : 'false',
    radiuses: roadRadiuses(request.waypoints.length),
  });
  if (request.avoid && request.avoid.length > 0) {
    const exclude = request.avoid
      .map((item) => OSRM_EXCLUDE_BY_AVOID[item])
      .filter(Boolean)
      .join(',');
    if (exclude) query.set('exclude', exclude);
  }

  const profile = PROFILE_BY_MODE[request.mode];
  const congestion = congestionMultiplier(
    request.departureTime,
    request.timezone,
    request.mode,
  );

  const outcome = await fetchFromMirrors(
    baseUrls,
    { service: 'route', profile, coords, query },
    (payload: { code?: string; routes?: OsrmRoute[] }): RouteResult => {
      if (payload.code === 'NoSegment') {
        throw PublicApiError.unprocessable(
          PublicErrorCode.NO_ROUTE_FOUND,
          `No road within ${MAX_ROAD_DISTANCE_METERS / 1000} km of one of these points: this installation has no routes there.`,
        );
      }
      if (payload.code === 'NoRoute' || !payload.routes?.length) {
        throw PublicApiError.unprocessable(
          PublicErrorCode.NO_ROUTE_FOUND,
          "Aucun itinéraire routier n'a pu être calculé entre ces points.",
        );
      }
      return {
        engine: ENGINE,
        routes: dropFoldedAlternatives(
          payload.routes.map((r) =>
            toRoute(r, request.mode, request.waypoints, congestion),
          ),
        ),
      };
    },
  );
  if (outcome.ok) {
    return {
      ...outcome.value,
      modeFallback: modeFallbackFor(request.mode, outcome.baseUrl),
    };
  }

  logger.error(
    `Tous les moteurs OSRM ont échoué: ${String(outcome.lastError)}`,
  );
  throw enginesUnavailable(
    "Le service de calcul d'itinéraires est temporairement indisponible.",
  );
}
