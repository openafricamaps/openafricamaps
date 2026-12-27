import { Injectable, Logger } from '@nestjs/common';
import {
  OamApiError,
  OamClient,
  type DirectionsResult,
  type MatrixResult,
  type OamEnvelope,
  type TransportMode,
} from '@openafricamaps/sdk';
import type { Line, Place, Point, Polygon, VehicleKind } from '@contract';
import { ApiError } from '../common/api-error.js';
import { memo } from '../common/memo.js';
import type { Spot } from '../common/zod-pipe.js';
import { config } from '../config.js';
import type { Before } from '../domain/tour.js';

const MODES: Record<VehicleKind, TransportMode> = {
  moto: 'motorcycle',
  car: 'driving',
  tricycle: 'tricycle',
  truck: 'truck',
};
/** Limite des origines de `matrix`, côté serveur OAM. */
export const MATRIX_ORIGINS = 25;

export interface Leg {
  meters: number;
  seconds: number;
}
export interface Trip {
  distanceMeters: number;
  durationSeconds: number;
  geometry: Line;
  legs: Leg[];
  /** Calculé pour une voiture, faute de moteur pour ce véhicule. */
  carRoute: boolean;
}

/**
 * La seule porte vers OpenAfricaMaps, avec la clé privée.
 *
 * Un refus du service (400, 404…) et une panne ne se traitent pas pareil : le
 * premier dit que la demande est impossible, la seconde qu'il faut réessayer.
 */
@Injectable()
export class OamService {
  private readonly logger = new Logger('OpenAfricaMaps');
  private readonly oam = new OamClient({
    baseUrl: config().OAM_URL,
    apiKey: config().OAM_API_KEY,
    // Quelqu'un attend devant son écran : 15 s et deux reprises seraient trop.
    timeoutMs: 6_000,
    maxRetries: 1,
  });

  /** Trajet par des points donnés, dans cet ordre, ou une erreur claire s'il n'y a pas de route. */
  async trip(points: Point[], vehicle: VehicleKind): Promise<Trip> {
    const [from, ...rest] = points.map(bare);
    const to = rest.pop()!;
    const { data, meta } = await this.ask(() =>
      this.oam.directions({
        from: from!,
        to,
        via: rest.length ? rest : undefined,
        mode: MODES[vehicle],
      }),
    );
    const [route] = data.routes;
    if (!route || route.geometry.coordinates.length < 2) throw noRoute();
    return readTrip(route, meta.modeFallback !== undefined);
  }

  /**
   * Le meilleur ordre pour des arrêts, d'après `optimize`. Les règles comptent
   * les arrêts à partir de 1, comme le service : 0 est le livreur.
   */
  async optimize(
    start: Point,
    stops: Point[],
    vehicle: VehicleKind,
    rules: readonly Before[],
  ): Promise<{ order: number[]; trip: Trip }> {
    const { data, meta } = await this.ask(() =>
      this.oam.optimize({
        waypoints: [start, ...stops].map(bare),
        mode: MODES[vehicle],
        source: 'first',
        roundtrip: false,
        before: rules.length ? rules.map(({ first, then }) => [first, then] as const) : undefined,
      }),
    );
    return {
      order: data.waypointOrder.filter((index) => index > 0),
      trip: readTrip(data.route, meta.modeFallback !== undefined),
    };
  }

  /** Durées et distances entre des points. Null si le service est en panne. */
  async matrix(
    origins: Point[],
    vehicle: VehicleKind,
    destinations?: Point[],
  ): Promise<MatrixResult | null> {
    try {
      const { data } = await this.oam.matrix({
        origins: origins.map(bare),
        destinations: destinations?.map(bare),
        mode: MODES[vehicle],
      });
      return data;
    } catch (error) {
      this.warn('matrix', error);
      return null;
    }
  }

  /** Durée d'un trajet, en secondes. Null si le service est en panne. */
  async secondsTo(from: Point, to: Point, vehicle: VehicleKind): Promise<number | null> {
    try {
      const { data } = await this.oam.eta({ from: bare(from), to: bare(to), mode: MODES[vehicle] });
      return Math.round(data.durationSeconds);
    } catch (error) {
      this.warn('eta', error);
      return null;
    }
  }

  /** Itinéraire guidé : la réponse du SDK, que `NavigationSession` lit telle quelle. */
  navigation(
    from: Point,
    to: Point,
    vehicle: VehicleKind,
    destinationName: string,
  ): Promise<OamEnvelope<DirectionsResult>> {
    return this.ask(() =>
      this.oam.navigation({ from: bare(from), to: bare(to), mode: MODES[vehicle], lang: 'fr', destinationName }),
    );
  }

  /** Une adresse et une zone ne changent pas d'une minute à l'autre : les redemander userait le quota. */
  private readonly reverse = memo(
    keyOf,
    (point: Point) => this.ask(() => this.oam.reverse(point, { lang: 'fr' })),
    { minutes: 30, most: 2_000 },
  );
  readonly zone = memo(
    (center: Point, minutes: number) => `${keyOf(center)}:${minutes}`,
    (center: Point, minutes: number) => this.zoneAround(center, minutes),
    { minutes: 30, most: 200 },
  );

  /** Jusqu'où une moto va en tant de minutes : la zone de livraison d'un commerce. */
  private async zoneAround(center: Point, minutes: number): Promise<Polygon> {
    const { data } = await this.ask(() =>
      this.oam.isochrone({ center: bare(center), contours: [minutes], mode: 'motorcycle' }),
    );
    const [feature] = data.features;
    if (!feature?.properties.reachable || feature.geometry?.type !== 'Polygon') {
      throw new ApiError(
        422,
        'NO_ZONE',
        'Aucune route ne part de ce point. Rapprochez le commerce d’une rue.',
      );
    }
    return { type: 'Polygon', coordinates: feature.geometry.coordinates };
  }

  /**
   * Nom, repère et Plus Code d'un point. Le nom choisi dans la recherche reste le
   * nom du lieu.
   */
  async describe(point: Point | Spot): Promise<Place> {
    const { data } = await this.reverse(bare(point));
    const area = data.locality?.name ?? data.breadcrumb.at(-1)?.name ?? data.country.name;
    const landmark = data.landmark ? (data.humanAddress.split(', ')[0] ?? null) : null;
    const label = ('name' in point && point.name) || area;
    // Le service donne souvent le lieu lui-même pour repère : on garde le quartier.
    const itself = data.landmark !== null && sameName(data.landmark.name, label);
    return {
      latitude: point.latitude,
      longitude: point.longitude,
      label,
      area,
      landmark: itself || !landmark ? (sameName(label, area) ? null : area) : landmark,
      plusCode: data.plusCode.local,
    };
  }

  /** Distance de chaque point au bord de la zone desservie : 0 s'il est dedans. */
  async distanceToArea(points: Point[]): Promise<number[]> {
    const { data } = await this.ask(() =>
      this.oam.geofence({
        points: points.map((point, index) => ({ id: String(index), ...bare(point) })),
        zones: [{ id: 'service', area: config().SERVICE_AREA }],
      }),
    );
    return points.map((_, index) => {
      const answer = data.find((one) => one.point === String(index));
      if (!answer || answer.inside.length > 0) return 0;
      return answer.nearest?.distanceMeters ?? Infinity;
    });
  }

  private async ask<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof OamApiError && error.status < 500 && error.status !== 429) {
        if (error.status === 404 || error.status === 422 || /ROUTE/.test(error.code)) throw noRoute();
        this.warn(error.code, error);
        if (error.status === 401 || error.status === 403) throw ApiError.mapsDown();
        throw new ApiError(422, 'MAPS_REFUSED', 'Le service de cartes a refusé cette demande.');
      }
      this.warn('appel', error);
      throw ApiError.mapsDown();
    }
  }

  private warn(what: string, error: unknown): void {
    this.logger.warn(`${what} : ${error instanceof Error ? error.message : String(error)}`);
  }
}

const noRoute = () => new ApiError(422, 'NO_ROUTE', 'Aucune route ne relie ces deux points.');

/** Cinq décimales font un mètre. */
const keyOf = ({ latitude, longitude }: Point) => `${latitude.toFixed(5)},${longitude.toFixed(5)}`;

/** Le service refuse un champ de trop, comme le nom ou la consigne. */
const bare = ({ latitude, longitude }: Point): Point => ({ latitude, longitude });

function readTrip(
  route: DirectionsResult['routes'][number],
  carRoute: boolean,
): Trip {
  return {
    distanceMeters: Math.round(route.distanceMeters),
    durationSeconds: Math.round(route.durationSeconds),
    geometry: route.geometry,
    legs: route.legs.map((leg) => ({
      meters: Math.round(leg.distanceMeters),
      seconds: Math.round(leg.durationSeconds),
    })),
    carRoute,
  };
}

function sameName(a: string, b: string): boolean {
  const plain = (text: string) =>
    text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
  return plain(a) === plain(b);
}
