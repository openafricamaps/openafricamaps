import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { timezoneAt } from './departure-timezone';
import { withLandmarks } from './maneuver-landmarks';
import { OsrmRoutingProvider } from './osrm.provider';
import {
  routeCacheKey,
  matrixCacheKey,
  isochroneCacheKey,
  optimizeCacheKey,
} from './route-cache-keys';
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
import { trafficProfileEnabled } from './traffic-profile';

/** Un itinéraire entre deux points fixes ne change pas d'une minute à l'autre. */
const ROUTE_CACHE_TTL_SECONDS = 300;

/**
 * Une isochrone coûte une matrice de 96 cellules et ne dépend d'aucune donnée
 * temps réel : la garder une heure évite qu'un tableau de bord qui se
 * rafraîchit ne la recalcule à l'identique toutes les cinq minutes.
 */
const ISOCHRONE_CACHE_TTL_SECONDS = 3600;

/** OSRM, avec un cache et l'heure locale du départ. */
@Injectable()
export class RoutingService {
  private readonly logger = new Logger(RoutingService.name);

  constructor(
    private readonly redis: RedisService,
    private readonly osrm: OsrmRoutingProvider,
    private readonly prisma: PrismaService,
  ) {}

  async route(request: RouteRequest): Promise<RouteResult> {
    const localized = await this.withLocalTime(request);

    return this.redis.remember(
      routeCacheKey(localized),
      ROUTE_CACHE_TTL_SECONDS,
      () => this.osrm.route(localized),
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
    return this.redis.remember(
      matrixCacheKey(request),
      ROUTE_CACHE_TTL_SECONDS,
      () => this.osrm.matrix(request),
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
    return this.osrm.match(request);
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
    return this.redis.remember(
      isochroneCacheKey(request),
      ISOCHRONE_CACHE_TTL_SECONDS,
      () => this.osrm.isochrone(request),
    );
  }

  async optimize(request: OptimizeRequest): Promise<OptimizeResult> {
    return this.redis.remember(
      optimizeCacheKey(request),
      ROUTE_CACHE_TTL_SECONDS,
      () => this.osrm.optimize(request),
    );
  }

  nearest(request: NearestRequest): Promise<NearestResult> {
    return this.osrm.nearest(request);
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
}
