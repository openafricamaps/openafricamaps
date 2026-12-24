import type {
  IsochroneRequest,
  MatrixRequest,
  OptimizeRequest,
} from './routing-operations.types';
import type { RouteRequest } from './routing.types';
import { congestionMultiplier } from './traffic-profile';

/**
 * Coordonnées arrondies à 5 décimales (~1 m) dans la clé de cache : deux
 * requêtes issues d'un même point GPS bruité partagent ainsi leur résultat,
 * sans jamais confondre deux points réellement distincts.
 */
export function routeCacheKey(request: RouteRequest, engine: string): string {
  const points = request.waypoints
    .map((w) => `${w.latitude.toFixed(5)},${w.longitude.toFixed(5)}`)
    .join('|');
  const avoid = request.avoid?.length
    ? `:avoid=${[...request.avoid].sort().join(',')}`
    : '';
  const congestion = congestionMultiplier(
    request.departureTime,
    request.timezone,
    request.mode,
  );
  const traffic = congestion !== 1 ? `:cong=${congestion.toFixed(2)}` : '';
  return `oam:public:route:${engine}:${request.mode}:${request.alternatives ? 'alt' : 'single'}${avoid}${traffic}:${points}`;
}

/**
 * La matrice dépend de l'ORDRE des points : deux listes identiques permutées
 * ne donnent pas la même réponse, et ne doivent donc pas partager une entrée.
 */
export function matrixCacheKey(request: MatrixRequest, engine: string): string {
  const format = (points: MatrixRequest['origins']) =>
    points
      .map((p) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`)
      .join('|');
  return `oam:public:matrix:${engine}:${request.mode}:${format(request.origins)}>${format(request.destinations)}`;
}

/**
 * Les contours sont TRIÉS dans la clé : `contours=10,5` et `contours=5,10`
 * décrivent la même demande et doivent partager leur entrée de cache.
 */
export function isochroneCacheKey(
  request: IsochroneRequest,
  engine: string,
): string {
  const contours = [...new Set(request.contourMinutes)]
    .sort((a, b) => a - b)
    .join(',');
  const center = `${request.center.latitude.toFixed(5)},${request.center.longitude.toFixed(5)}`;
  return `oam:public:isochrone:${engine}:${request.mode}:${center}:${contours}`;
}

export function optimizeCacheKey(
  request: OptimizeRequest,
  engine: string,
): string {
  const points = request.waypoints
    .map((w) => `${w.latitude.toFixed(5)},${w.longitude.toFixed(5)}`)
    .join('|');
  const flags = [
    request.roundtrip === false ? 'open' : 'round',
    request.source ?? 'any',
    request.destination ?? 'any',
  ].join(':');
  return `oam:public:optimize:${engine}:${request.mode}:${flags}:${points}`;
}
