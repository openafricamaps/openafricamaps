import { Injectable } from '@nestjs/common';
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
} from '../routing-operations.types';
import type { RoutingProvider } from '../routing-provider';
import type {
  RouteRequest,
  RouteResult,
  TransportMode,
} from '../routing.types';
import { valhallaBaseUrl } from './valhalla.config';
import { valhallaIsochrone } from './valhalla-isochrone';
import { valhallaMatch } from './valhalla-match';
import { valhallaMatrix } from './valhalla-matrix';
import { valhallaNearest } from './valhalla-nearest';
import { valhallaRoute } from './valhalla-route';
import { valhallaOptimize } from './valhalla-trip';

@Injectable()
export class ValhallaRoutingProvider implements RoutingProvider {
  readonly name = 'valhalla';

  supports(_mode: TransportMode): boolean {
    return valhallaBaseUrl() !== null;
  }

  route(request: RouteRequest): Promise<RouteResult> {
    return valhallaRoute(request);
  }

  matrix(request: MatrixRequest): Promise<MatrixResult> {
    return valhallaMatrix(request);
  }

  match(request: MapMatchRequest): Promise<MapMatchResult> {
    return valhallaMatch(request);
  }

  isochrone(request: IsochroneRequest): Promise<IsochroneResult> {
    return valhallaIsochrone(request);
  }

  optimize(request: OptimizeRequest): Promise<OptimizeResult> {
    return valhallaOptimize(request);
  }

  nearest(request: NearestRequest): Promise<NearestResult> {
    return valhallaNearest(request);
  }
}
