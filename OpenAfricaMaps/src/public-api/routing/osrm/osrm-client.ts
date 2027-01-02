import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import type { ModeFallback, TransportMode } from '../routing.types';
import { REQUEST_TIMEOUT_MS } from './osrm.config';

/** Un appel OSRM : service, profil, coordonnées `lng,lat;…` et paramètres. */
export interface OsrmCall {
  service: 'route' | 'table' | 'match' | 'trip' | 'nearest';
  profile: string;
  coords: string;
  query: URLSearchParams;
}

/** Issue d'un parcours des miroirs : le résultat et l'instance qui l'a donné, ou la dernière erreur. */
export type MirrorOutcome<R> =
  { ok: true; value: R; baseUrl: string } | { ok: false; lastError: unknown };

/**
 * Codes qu'OSRM renvoie avec un HTTP 400 quand la DEMANDE est sans issue
 * (points trop loin d'une route, aucun chemin) : un autre miroir répondrait
 * pareil. Leur corps va donc à `read`, qui les traduit en `NO_ROUTE_FOUND` —
 * pas en « service indisponible ».
 */
const OSRM_UNANSWERABLE_CODES = new Set([
  'NoRoute',
  'NoSegment',
  'NoMatch',
  'NoTable',
  'NoTrips',
]);

/**
 * OSRM n'évite ensemble que les combinaisons déclarées dans ses règles
 * (`excludable`, dans `docker/osrm/*.lua`) : la demande est en cause, pas le moteur.
 */
const UNSUPPORTED_EXCLUDE = /^exclude flag/i;

/**
 * Appelle un service OSRM sur les miroirs, dans l'ordre.
 *
 * Une seule boucle pour `route`, `table` et `match` : même bascule de miroirs,
 * même délai, même traitement d'erreurs — trois copies auraient divergé au
 * premier correctif. `read` interprète la réponse ; une `PublicApiError` qu'il
 * lève décrit la demande, pas le serveur, et remonte sans essayer le miroir
 * suivant.
 */
export async function fetchFromMirrors<T, R>(
  baseUrls: string[],
  call: OsrmCall,
  read: (payload: T) => R,
): Promise<MirrorOutcome<R>> {
  const { service, profile, coords, query } = call;
  let lastError: unknown = null;

  for (const base of baseUrls) {
    const root = base.includes('{profile}')
      ? base.replace('{profile}', profile)
      : base;
    const url = `${root}/${service}/v1/${profile}/${coords}?${query.toString()}`;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      // `finally` et non une ligne après l'await : sur un échec réseau, le
      // minuteur resterait sinon armé jusqu'à son terme.
      const response = await fetch(url, {
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (!response.ok) {
        const payload =
          response.status === 400
            ? ((await response.json().catch(() => null)) as {
                code?: string;
                message?: string;
              } | null)
            : null;
        if (payload?.code && OSRM_UNANSWERABLE_CODES.has(payload.code)) {
          return { ok: true, value: read(payload as T), baseUrl: base };
        }
        if (UNSUPPORTED_EXCLUDE.test(payload?.message ?? '')) {
          throw PublicApiError.badRequest(
            PublicErrorCode.INVALID_PARAMETER,
            'These `avoid` values cannot be used together for this mode. Ask for fewer of them.',
            'avoid',
          );
        }
        lastError = new Error(`HTTP ${response.status}`);
        continue;
      }

      return {
        ok: true,
        value: read((await response.json()) as T),
        baseUrl: base,
      };
    } catch (error) {
      if (error instanceof PublicApiError) throw error;
      lastError = error;
    }
  }

  return { ok: false, lastError };
}

/**
 * Lecture commune de `table` et `match` : `NoSegment` et `NoMatch` décrivent
 * la demande, pas le serveur — changer de miroir ne changerait rien.
 */
export function requireOkCode<T extends { code?: string }>(payload: T): T {
  if (payload.code && payload.code !== 'Ok') {
    throw PublicApiError.unprocessable(
      PublicErrorCode.NO_ROUTE_FOUND,
      'Aucun résultat pour ces points. Vérifiez qu’ils sont proches d’une route.',
    );
  }
  return payload;
}

/** Tous les miroirs ont échoué : le service de calcul est indisponible. */
export function enginesUnavailable(message: string): PublicApiError {
  return PublicApiError.unavailable(
    PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
    message,
  );
}

/** Réponse d'OSRM, et l'avertissement si la voiture a remplacé le mode demandé. */
export interface OsrmAnswer<T> {
  payload: T;
  modeFallback?: ModeFallback;
}

/** `table` ou `match` sur les miroirs, réponse contrôlée (`requireOkCode`). */
export type OsrmServiceCall = <T extends { code?: string }>(
  service: OsrmCall['service'],
  mode: TransportMode,
  coords: string,
  query: URLSearchParams,
) => Promise<OsrmAnswer<T>>;
