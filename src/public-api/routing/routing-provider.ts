import {
  IsochroneRequest,
  IsochroneResult,
  MapMatchRequest,
  MapMatchResult,
  MatrixRequest,
  MatrixResult,
  NearestRequest,
  NearestResult,
  OptimizeRequest,
  OptimizeResult,
} from './routing-operations.types';
import { RouteRequest, RouteResult, TransportMode } from './routing.types';

/**
 * Un moteur de calcul d'itinéraires.
 *
 * Implémentations envisageables : OSRM (actuel), Valhalla, GraphHopper. La
 * sélection se fait par configuration, jamais en dur dans le code appelant.
 */
export interface RoutingProvider {
  readonly name: string;
  supports(mode: TransportMode, countryCode?: string): boolean;
  route(request: RouteRequest): Promise<RouteResult>;
  /**
   * Distances et durées entre plusieurs points.
   *
   * Facultatif : tous les moteurs n'exposent pas ce service. Le service de
   * routage refuse alors proprement, plutôt que de laisser une implémentation
   * mentir sur ce qu'elle sait faire.
   */
  matrix?(request: MatrixRequest): Promise<MatrixResult>;
  /** Recalage d'une trace GPS sur le réseau routier. Facultatif, même raison. */
  match?(request: MapMatchRequest): Promise<MapMatchResult>;
  /**
   * Zone atteignable en un temps donné. Facultatif, même raison : certains
   * moteurs la calculent nativement, d'autres la dérivent, d'autres pas du tout.
   */
  isochrone?(request: IsochroneRequest): Promise<IsochroneResult>;
  optimize?(request: OptimizeRequest): Promise<OptimizeResult>;
  nearest?(request: NearestRequest): Promise<NearestResult>;
}

/**
 * Un moteur sachant calculer une matrice.
 *
 * Le type existe pour que l'appelant obtienne une MÉTHODE, et non une propriété
 * facultative : appeler `provider.matrix(…)` après une garde est lisible, alors
 * qu'un `!` ou un `.call` ne dit rien de l'intention.
 */
export interface MatrixCapableProvider extends RoutingProvider {
  matrix(request: MatrixRequest): Promise<MatrixResult>;
}

export interface MatchCapableProvider extends RoutingProvider {
  match(request: MapMatchRequest): Promise<MapMatchResult>;
}

export function supportsMatrix(
  provider: RoutingProvider,
): provider is MatrixCapableProvider {
  return typeof provider.matrix === 'function';
}

export function supportsMatch(
  provider: RoutingProvider,
): provider is MatchCapableProvider {
  return typeof provider.match === 'function';
}

/**
 * Un moteur sachant produire une isochrone.
 *
 * Facultatif au même titre que `matrix` et `match` : Valhalla la calcule
 * nativement, OSRM la dérive d'un échantillonnage. Le service refuse proprement
 * plutôt que de laisser une implémentation mentir sur ce qu'elle sait faire.
 */
export interface IsochroneCapableProvider extends RoutingProvider {
  isochrone(request: IsochroneRequest): Promise<IsochroneResult>;
}

export function supportsIsochrone(
  provider: RoutingProvider,
): provider is IsochroneCapableProvider {
  return typeof provider.isochrone === 'function';
}

export interface OptimizeCapableProvider extends RoutingProvider {
  optimize(request: OptimizeRequest): Promise<OptimizeResult>;
}

export interface NearestCapableProvider extends RoutingProvider {
  nearest(request: NearestRequest): Promise<NearestResult>;
}

export function supportsOptimize(
  provider: RoutingProvider,
): provider is OptimizeCapableProvider {
  return typeof provider.optimize === 'function';
}

export function supportsNearest(
  provider: RoutingProvider,
): provider is NearestCapableProvider {
  return typeof provider.nearest === 'function';
}
