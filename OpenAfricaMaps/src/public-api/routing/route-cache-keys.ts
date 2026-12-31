import type {
  IsochroneRequest,
  MatrixRequest,
  OptimizeRequest,
} from './routing-operations.types';
import type { RouteRequest } from './routing.types';
import { congestionMultiplier } from './traffic-profile';
import { chosenTag } from '../../settings/runtime-settings';

/** These settings of the administration change every answer. */
const tuning = () => chosenTag('OAM_PROFILES', 'OAM_ETA_FACTOR');

const rushTag = (congestion = 1) =>
  congestion !== 1 ? `:cong=${congestion.toFixed(2)}` : '';

/**
 * Coordonnées arrondies à 5 décimales (~1 m) dans la clé de cache : deux
 * requêtes issues d'un même point GPS bruité partagent ainsi leur résultat,
 * sans jamais confondre deux points réellement distincts.
 */
export function routeCacheKey(request: RouteRequest): string {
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
  return `oam:public:route:${request.mode}:${request.alternatives ? 'alt' : 'single'}${avoid}${rushTag(congestion)}${tuning()}:${points}`;
}

/**
 * La matrice dépend de l'ORDRE des points : deux listes identiques permutées
 * ne donnent pas la même réponse, et ne doivent donc pas partager une entrée.
 */
export function matrixCacheKey(request: MatrixRequest): string {
  const format = (points: MatrixRequest['origins']) =>
    points
      .map((p) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`)
      .join('|');
  return `oam:public:matrix:${request.mode}${rushTag(request.congestion)}${tuning()}:${format(request.origins)}>${format(request.destinations)}`;
}

/**
 * Les contours sont TRIÉS dans la clé : `contours=10,5` et `contours=5,10`
 * décrivent la même demande et doivent partager leur entrée de cache.
 */
export function isochroneCacheKey(request: IsochroneRequest): string {
  const contours = [...new Set(request.contourMinutes)]
    .sort((a, b) => a - b)
    .join(',');
  const center = `${request.center.latitude.toFixed(5)},${request.center.longitude.toFixed(5)}`;
  return `oam:public:isochrone:${request.mode}${rushTag(request.congestion)}${tuning()}:${center}:${contours}`;
}

export function optimizeCacheKey(request: OptimizeRequest): string {
  const points = request.waypoints
    .map((w) => `${w.latitude.toFixed(5)},${w.longitude.toFixed(5)}`)
    .join('|');
  const flags = [
    request.roundtrip === false ? 'open' : 'round',
    request.source ?? 'any',
    request.destination ?? 'any',
  ].join(':');
  const before = request.before?.length
    ? `:before=${request.before.map((pair) => pair.join('<')).join(',')}`
    : '';
  return `oam:public:optimize:${request.mode}${rushTag(request.congestion)}${tuning()}:${flags}${before}:${points}`;
}
