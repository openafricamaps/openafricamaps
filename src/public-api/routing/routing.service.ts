import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import { timezoneAt } from './departure-timezone';
import { withLandmarks } from './maneuver-landmarks';
import { OsrmRoutingProvider } from './osrm.provider';
import {
  routeCacheKey,
  matrixCacheKey,
  isochroneCacheKey,
  optimizeCacheKey,
} from './route-cache-keys';
import {
  supportsIsochrone,
  supportsMatch,
  supportsMatrix,
  supportsNearest,
  supportsOptimize,
} from './routing-provider';
import type {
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
import type { RouteRequest, RouteResult } from './routing.types';
import type { RoutingProvider } from './routing-provider';
import { trafficProfileEnabled } from './traffic-profile';

/**
 * Sélectionne le moteur d'itinéraires et met les résultats en cache.
 *
 * Le choix du moteur est une décision d'INFRASTRUCTURE, jamais du code appelant.
 * Ajouter Valhalla demain consiste à écrire une classe implémentant
 * `RoutingProvider` et à l'enregistrer ici — aucun contrôleur, aucun
 * sérialiseur et aucun client externe n'en est affecté.
 */

/** Un itinéraire entre deux points fixes ne change pas d'une minute à l'autre. */
const ROUTE_CACHE_TTL_SECONDS = 300;

/**
 * Une isochrone coûte une matrice de 96 cellules et ne dépend d'aucune donnée
 * temps réel : la garder une heure évite qu'un tableau de bord qui se
 * rafraîchit ne la recalcule à l'identique toutes les cinq minutes.
 */
const ISOCHRONE_CACHE_TTL_SECONDS = 3600;

@Injectable()
export class RoutingService {
  private readonly logger = new Logger(RoutingService.name);

  constructor(
    private readonly redis: RedisService,
    private readonly osrm: OsrmRoutingProvider,
    private readonly prisma: PrismaService,
  ) {}

  async route(request: RouteRequest): Promise<RouteResult> {
    // La garde vit dans `providerFor` : un mode non pris en charge est une
    // erreur explicite, et une seule règle sert les trois services.
    const provider = this.providerFor(request.mode);
    const localized = await this.withLocalTime(request);

    return this.redis.remember(
      routeCacheKey(localized, provider.name),
      ROUTE_CACHE_TTL_SECONDS,
      () => provider.route(localized),
    );
  }

  /**
   * Un itinéraire dont les virages sans nom de rue portent un repère visible.
   * Les repères sont un plus : sans eux, l'itinéraire est servi tel quel.
   */
  async navigate(request: RouteRequest): Promise<RouteResult> {
    const result = await this.route(request);
    try {
      return await withLandmarks(this.prisma, result);
    } catch (error) {
      this.logger.warn(`Repères de navigation indisponibles: ${String(error)}`);
      return result;
    }
  }

  /**
   * Distances et durées entre plusieurs points.
   *
   * Mis en cache comme un itinéraire : une matrice entre points fixes ne change
   * pas d'une minute à l'autre, et c'est l'appel le plus coûteux de l'API — un
   * 10 × 10 vaut cent itinéraires.
   */
  async matrix(request: MatrixRequest): Promise<MatrixResult> {
    const provider = this.providerFor(request.mode);
    if (!supportsMatrix(provider)) {
      throw PublicApiError.unavailable(
        PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
        'Le moteur actuel ne fournit pas de calcul de matrice.',
      );
    }

    return this.redis.remember(
      matrixCacheKey(request, provider.name),
      ROUTE_CACHE_TTL_SECONDS,
      () => provider.matrix(request),
    );
  }

  /**
   * Recalage d'une trace GPS sur le réseau routier.
   *
   * VOLONTAIREMENT SANS CACHE : deux traces ne sont jamais identiques, et une
   * clé construite sur des dizaines de points coûterait plus cher à calculer
   * qu'elle ne ferait économiser.
   */
  match(request: MapMatchRequest): Promise<MapMatchResult> {
    const provider = this.providerFor(request.mode);
    if (!supportsMatch(provider)) {
      throw PublicApiError.unavailable(
        PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
        'Le moteur actuel ne fournit pas de recalage sur le réseau.',
      );
    }
    return provider.match(request);
  }

  /**
   * Zone atteignable en un temps donné.
   *
   * MIS EN CACHE PLUS LONGTEMPS QU'UN ITINÉRAIRE : le calcul mobilise une
   * matrice de 96 cellules, et une zone de livraison ou un rayon
   * d'intervention est typiquement redemandé à l'identique par un tableau de
   * bord qui se rafraîchit. Le résultat, lui, ne bouge pas — il ne dépend
   * d'aucune donnée temps réel.
   */
  async isochrone(request: IsochroneRequest): Promise<IsochroneResult> {
    const provider = this.providerFor(request.mode);
    if (!supportsIsochrone(provider)) {
      throw PublicApiError.unavailable(
        PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
        "Le moteur actuel ne fournit pas de calcul d'isochrone.",
      );
    }

    return this.redis.remember(
      isochroneCacheKey(request, provider.name),
      ISOCHRONE_CACHE_TTL_SECONDS,
      () => provider.isochrone(request),
    );
  }

  async optimize(request: OptimizeRequest): Promise<OptimizeResult> {
    const provider = this.providerFor(request.mode);
    if (!supportsOptimize(provider)) {
      throw PublicApiError.unavailable(
        PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
        'The current routing engine does not support route optimization.',
      );
    }
    return this.redis.remember(
      optimizeCacheKey(request, provider.name),
      ROUTE_CACHE_TTL_SECONDS,
      () => provider.optimize(request),
    );
  }

  nearest(request: NearestRequest): Promise<NearestResult> {
    const provider = this.providerFor(request.mode);
    if (!supportsNearest(provider)) {
      throw PublicApiError.unavailable(
        PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
        'The current routing engine does not support snap-to-road nearest lookup.',
      );
    }
    return provider.nearest(request);
  }

  /**
   * Ajoute le fuseau du départ, uniquement quand le profil de trafic en dépend.
   * Une base indisponible dégrade l'ETA (heures lues en UTC), jamais l'itinéraire.
   */
  private async withLocalTime(request: RouteRequest): Promise<RouteRequest> {
    if (request.timezone || !trafficProfileEnabled()) return request;
    try {
      const timezone = await timezoneAt(this.prisma, request.waypoints[0]);
      return timezone ? { ...request, timezone } : request;
    } catch (error) {
      this.logger.warn(
        `Fuseau horaire du départ indisponible, heures lues en UTC: ${String(error)}`,
      );
      return request;
    }
  }

  private providerFor(mode: RouteRequest['mode']): RoutingProvider {
    if (!this.osrm.supports(mode)) {
      throw new Error(`Aucun moteur ne prend en charge le mode ${mode}`);
    }
    return this.osrm;
  }
}
