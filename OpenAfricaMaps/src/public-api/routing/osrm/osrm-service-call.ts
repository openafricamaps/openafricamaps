import type { Logger } from '@nestjs/common';
import type { TransportMode } from '../routing.types';
import {
  enginesUnavailable,
  fetchFromMirrors,
  type OsrmAnswer,
  type OsrmServiceCall,
  requireOkCode,
} from './osrm-client';
import { modeFallbackFor, PROFILE_BY_MODE } from './osrm.config';

/**
 * `table` ou `match` sur les miroirs : réponse contrôlée par `requireOkCode`,
 * indisponibilité journalisée puis signalée si tous les miroirs échouent.
 */
export function createServiceCall(
  /** Miroirs d'un mode (le profil moto a les siens). */
  baseUrlsFor: (mode: TransportMode) => string[],
  logger: Logger,
): OsrmServiceCall {
  return async <T extends { code?: string }>(
    service: 'table' | 'match' | 'trip' | 'nearest',
    mode: TransportMode,
    coords: string,
    query: URLSearchParams,
  ): Promise<OsrmAnswer<T>> => {
    const baseUrls = baseUrlsFor(mode);
    if (baseUrls.length === 0) {
      throw enginesUnavailable(
        `No routing engine configured for mode "${mode}".`,
      );
    }
    const profile = PROFILE_BY_MODE[mode];
    const call = { service, profile, coords, query };
    const outcome = await fetchFromMirrors(baseUrls, call, requireOkCode<T>);
    if (outcome.ok) {
      return {
        payload: outcome.value,
        modeFallback: modeFallbackFor(mode, outcome.baseUrl),
      };
    }

    logger.error(
      `Tous les moteurs OSRM ont échoué (${service}): ${String(outcome.lastError)}`,
    );
    throw enginesUnavailable(
      'Le service de calcul est temporairement indisponible.',
    );
  };
}
