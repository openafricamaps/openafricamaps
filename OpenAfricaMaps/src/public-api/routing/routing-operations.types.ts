import {
  ModeFallback,
  Route,
  RoutePoint,
  TransportMode,
} from './routing.types';

// ─── Matrice ───────────────────────────────────────────────────────────────

export interface MatrixRequest {
  origins: RoutePoint[];
  destinations: RoutePoint[];
  mode: TransportMode;
  /** Now when omitted. */
  departureTime?: Date;
  /** Lengthening at rush hour, set by `RoutingService`. */
  congestion?: number;
}

export interface MatrixResult {
  /**
   * `durations[i][j]` : secondes pour aller de `origins[i]` à `destinations[j]`.
   * `null` quand le moteur ne trouve aucun chemin — à ne jamais confondre
   * avec zéro, qui signifie « même point ».
   */
  durations: Array<Array<number | null>>;
  /** Mêmes indices, en mètres. */
  distances: Array<Array<number | null>>;
  engine: string;
  modeFallback?: ModeFallback;
}

// ─── Recalage sur le réseau ────────────────────────────────────────────────

export interface MapMatchPoint extends RoutePoint {
  /**
   * Horodatage UNIX en secondes, quand la trace en porte un. Le moteur ne lit
   * qu'un point par seconde.
   */
  timestamp?: number;
  /** Précision GPS en mètres — aide le moteur à pondérer le point. */
  accuracyMeters?: number;
}

export interface MapMatchRequest {
  path: MapMatchPoint[];
  mode: TransportMode;
}

export interface MatchedPoint {
  /** Position recalée sur la route. */
  location: RoutePoint;
  /** Distance entre le point brut et sa projection, en mètres. */
  offsetMeters: number | null;
  /** Nom de la voie sur laquelle le point a été recalé. */
  streetName: string | null;
  /** Indice du point d'origine dans `path` — un point peut être écarté. */
  sourceIndex: number;
}

/** Portion continue de la trace : le moteur coupe là où elle devient incohérente. */
export interface MatchedSegment {
  geometry: { type: 'LineString'; coordinates: [number, number][] };
  distanceMeters: number;
  confidence: number | null;
}

export interface MapMatchResult {
  points: MatchedPoint[];
  /**
   * Tracé recalé complet. Entre deux `segments`, il franchit la coupure en
   * ligne droite : pour l'afficher sans ce raccord, dessiner `segments`.
   */
  geometry: { type: 'LineString'; coordinates: [number, number][] };
  segments: MatchedSegment[];
  /** Somme des segments ; la longueur des coupures, inconnue, n'y est pas. */
  distanceMeters: number;
  /**
   * Confiance du moteur, 0 à 1, pondérée par la longueur des segments. Une trace bruitée ou trop espacée descend
   * vite : au-dessous de 0,5, mieux vaut afficher la trace brute.
   */
  confidence: number | null;
  engine: string;
  modeFallback?: ModeFallback;
}

// ─── Isochrone ─────────────────────────────────────────────────────────────

export interface IsochroneRequest {
  center: RoutePoint;
  /**
   * Contours demandés, en MINUTES, ordre indifférent. Plusieurs contours dans
   * une seule requête : ils partagent le même calcul, et les facturer
   * séparément ferait payer trois fois le même travail.
   */
  contourMinutes: number[];
  mode: TransportMode;
  /** Now when omitted. */
  departureTime?: Date;
  /** Lengthening at rush hour, set by `RoutingService`. */
  congestion?: number;
}

export interface IsochroneContour {
  minutes: number;
  /**
   * `false` quand rien n'est atteignable dans ce budget de temps — un point
   * posé hors du réseau routier, ou un contour trop court pour rejoindre la
   * première route. `polygon` vaut alors `null`.
   */
  reachable: boolean;
  /** GeoJSON Polygon — coordonnées en [longitude, latitude], norme oblige. */
  polygon: { type: 'Polygon'; coordinates: [number, number][][] } | null;
}

export interface IsochroneResult {
  center: RoutePoint;
  mode: TransportMode;
  /** Toujours trié par durée croissante, quel que soit l'ordre demandé. */
  contours: IsochroneContour[];
  engine: string;
  modeFallback?: ModeFallback;
}

// ─── Route optimization (TSP / multi-stop) ─────────────────────────────────

export interface OptimizeRequest {
  waypoints: RoutePoint[];
  mode: TransportMode;
  roundtrip?: boolean;
  source?: 'any' | 'first';
  destination?: 'any' | 'last';
  /** Pairs of indices of `waypoints`: `[1, 2]` puts 1 before 2. */
  before?: Array<[number, number]>;
  /** Now when omitted. */
  departureTime?: Date;
  /** Lengthening at rush hour, set by `RoutingService`. */
  congestion?: number;
}

export interface OptimizedWaypoint {
  inputIndex: number;
  tripIndex: number;
  location: RoutePoint;
  name: string | null;
}

export interface OptimizeResult {
  route: Route;
  waypointOrder: number[];
  waypoints: OptimizedWaypoint[];
  engine: string;
  modeFallback?: ModeFallback;
}

// ─── Snap to road (Nearest) ────────────────────────────────────────────────

export interface NearestRequest {
  point: RoutePoint;
  mode: TransportMode;
  number?: number;
}

export interface NearestRoad {
  location: RoutePoint;
  distanceMeters: number;
  name: string | null;
}

export interface NearestResult {
  points: NearestRoad[];
  engine: string;
  modeFallback?: ModeFallback;
}
