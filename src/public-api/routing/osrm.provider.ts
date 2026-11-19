import { Injectable, Logger } from '@nestjs/common';
import { osrmBaseUrlsFor, PROFILE_BY_MODE } from './osrm/osrm.config';
import { osrmIsochrone } from './osrm/osrm-isochrone';
import { osrmMatch } from './osrm/osrm-match';
import { osrmMatrix } from './osrm/osrm-matrix';
import { osrmNearest } from './osrm/osrm-nearest';
import { osrmRoute } from './osrm/osrm-route';
import { osrmTrip } from './osrm/osrm-trip';
import { createServiceCall } from './osrm/osrm-service-call';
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
import type { RouteRequest, RouteResult, TransportMode } from './routing.types';
import type { RoutingProvider } from './routing-provider';

/**
 * Moteur OSRM — uniquement les instances OpenAfricaMaps (`OSRM_BASE_URL`, par défaut
 * l'OSRM local de docker-compose.yml ; `OSRM_MOTO_URL` pour les motos),
 * construites depuis le graphe OpenAfricaMaps par le job REBUILD_ROUTING. Aucun serveur
 * public de démonstration.
 *
 * Aucun type OSRM ne sort de `routing/osrm/`.
 */
@Injectable()
export class OsrmRoutingProvider implements RoutingProvider {
  readonly name = 'osrm';
  private readonly logger = new Logger(OsrmRoutingProvider.name);
  private readonly callOsrm = createServiceCall(osrmBaseUrlsFor, this.logger);

  supports(mode: TransportMode): boolean {
    return mode in PROFILE_BY_MODE;
  }

  route(request: RouteRequest): Promise<RouteResult> {
    return osrmRoute(
      request,
      osrmBaseUrlsFor(request.mode),
      this.name,
      this.logger,
    );
  }

  matrix(request: MatrixRequest): Promise<MatrixResult> {
    return osrmMatrix(request, this.callOsrm, this.name);
  }

  match(request: MapMatchRequest): Promise<MapMatchResult> {
    return osrmMatch(request, this.callOsrm, this.name);
  }

  isochrone(request: IsochroneRequest): Promise<IsochroneResult> {
    return osrmIsochrone(request, this.callOsrm, this.name);
  }

  optimize(request: OptimizeRequest): Promise<OptimizeResult> {
    return osrmTrip(request, this.callOsrm, this.name);
  }

  nearest(request: NearestRequest): Promise<NearestResult> {
    return osrmNearest(request, this.callOsrm, this.name);
  }
}
