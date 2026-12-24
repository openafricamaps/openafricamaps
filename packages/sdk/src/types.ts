export interface LatLng {
  latitude: number;
  longitude: number;
}

export type CoordinateInput = LatLng | readonly [number, number] | string;

export type TransportMode =
  | 'driving'
  | 'motorcycle'
  | 'tricycle'
  | 'truck'
  | 'walking'
  | 'cycling';

export type AvoidFeature = 'tolls' | 'ferries' | 'highways' | 'unpaved';

/**
 * Set when no engine for the requested mode answered and the result was
 * computed for a car: a truck may be sent on a road it cannot use.
 */
export interface ModeFallback {
  requested: TransportMode;
  used: TransportMode;
  message: string;
}

export interface OamMeta extends Record<string, unknown> {
  /** Routing endpoints only; absent when the requested mode was served. */
  modeFallback?: ModeFallback;
}

export interface OamEnvelope<T> {
  data: T;
  meta?: OamMeta;
}

export interface PlusCodePair {
  global: string;
  local?: string;
}

export interface GeocodeResultItem {
  name: string;
  location: LatLng;
  source: 'local' | 'osm' | 'plus_code';
  kind?: string;
  countryCode?: string;
  plusCode?: PlusCodePair;
  matchedSubstrings?: Array<{ offset: number; length: number }>;
  bbox?: [number, number, number, number];
}

export interface ReverseGeocodeResult {
  location?: LatLng;
  plusCode?: PlusCodePair;
  country?: { code: string; name: string };
  breadcrumb?: Array<{
    id?: string;
    name: string;
    slug?: string;
    level: number;
    localType?: string | null;
    countryCode?: string;
    parentId?: string | null;
  }>;
  /** @deprecated Use `breadcrumb` (returned by the v1 API). */
  areas?: Array<{ name: string; level: number; localType?: string }>;
  locality?: {
    id?: string;
    name: string;
    kind: string;
    distanceMeters?: number;
  } | null;
  landmark?: {
    id?: string;
    name: string;
    category?: string | null;
    distanceMeters: number;
    /** Where the point is, seen from the landmark; null when they coincide. */
    direction?: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW' | null;
  } | null;
  /** Spoken-style address, e.g. "À 40 m au nord de Pharmacie X, Bolibana, Bamako". */
  humanAddress?: string;
  /** Only with `includeBuilding`; null when none is known here. */
  building?: Building | null;
  resolution: 'POLYGON' | 'VORONOI' | 'NEAREST';
}

export interface Building {
  id: string;
  source: 'GOOGLE' | 'OVERTURE';
  location: LatLng;
  areaSquareMeters: number;
  /** 0 to 1; null when the source does not publish it. */
  confidence: number | null;
  locality: { id: string; name: string } | null;
  geometry: { type: 'MultiPolygon'; coordinates: [number, number][][][] };
  /** Set on a search by point; 0 inside the building. */
  distanceMeters?: number;
}

export interface PlaceItem {
  id: string;
  name: string;
  location: LatLng;
  category?: { slug: string; name: string };
  address?: string | null;
  isOpenNow?: boolean | null;
  source?: string;
  distanceMeters?: number;
}

export interface PlacesAggregateResult {
  total: number;
  /** Most frequent first; `slug: null` groups places without a category. */
  categories: Array<{ slug: string | null; name: string | null; count: number }>;
}

export interface ManeuverLandmark {
  id: string;
  name: string;
  category: string | null;
  distanceMeters: number;
  /** Turn after passing it, just before reaching it, or level with it. */
  position: 'after' | 'before' | 'at';
}

export interface RouteManeuver {
  type: string;
  modifier?: string;
  exit?: number;
  streetName: string | null;
  distanceMeters: number;
  durationSeconds: number;
  location: LatLng;
  instruction?: string;
  voiceInstruction?: string;
  /** Set by `navigation()` on turns without a street name, when one is known. */
  landmark?: ManeuverLandmark;
  importance?: 'critical' | 'important' | 'normal' | 'low';
  /** A second turn, too close to the first to be announced on its own. */
  secondary?: { type: string; modifier?: string; streetName: string | null };
  /** Headings in degrees (0 = north), absent when unknown. */
  bearingBefore?: number;
  bearingAfter?: number;
  /** Junctions met from this manoeuvre to the next one. */
  intersections?: Array<{
    location: LatLng;
    bearings: number[];
    lanes?: Array<{ indications: string[]; valid: boolean }>;
  }>;
}

export interface RouteLeg {
  distanceMeters: number;
  durationSeconds: number;
  maneuvers: RouteManeuver[];
}

export interface Route {
  distanceMeters: number;
  durationSeconds: number;
  geometry: { type: 'LineString'; coordinates: [number, number][] };
  legs: RouteLeg[];
}

export interface DirectionsResult {
  routes: Route[];
  engine: string;
  /** Language of the instructions, set by `navigation()`. */
  language?: string;
}

export interface EtaResult {
  mode: TransportMode;
  distanceMeters: number;
  durationSeconds: number;
  departAt: string;
  arriveAt: string;
  trafficAware: boolean;
  engine: string;
}

export interface MatrixResult {
  durations: Array<Array<number | null>>;
  distances: Array<Array<number | null>>;
  engine: string;
}

export interface MapMatchResult {
  points: Array<{
    location: LatLng;
    offsetMeters: number | null;
    streetName: string | null;
    sourceIndex: number;
  }>;
  geometry: { type: 'LineString'; coordinates: [number, number][] };
  /**
   * One entry per continuous stretch: a GPS gap splits the track. `geometry`
   * joins them all, so draw `segments` to avoid a straight line over the gap.
   */
  segments?: Array<{
    geometry: { type: 'LineString'; coordinates: [number, number][] };
    distanceMeters: number;
    confidence: number | null;
  }>;
  distanceMeters: number;
  confidence: number | null;
  engine: string;
}

export interface OptimizeResult {
  route: Route;
  waypointOrder: number[];
  waypoints: Array<{
    inputIndex: number;
    tripIndex: number;
    location: LatLng;
    name: string | null;
  }>;
  engine: string;
}

export interface NearestResult {
  points: Array<{
    location: LatLng;
    distanceMeters: number;
    name: string | null;
  }>;
  engine: string;
}

export interface IsochroneFeature {
  type: 'Feature';
  properties: {
    minutes: number;
    mode: TransportMode;
    reachable: boolean;
  };
  geometry: { type: 'Polygon'; coordinates: [number, number][][] } | null;
}

export interface IsochroneResult {
  type: 'FeatureCollection';
  features: IsochroneFeature[];
}

export interface OfflinePack {
  id: string;
  name: string;
  countryCode?: string;
  bbox: [number, number, number, number];
  maxzoom: number;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
  downloadUrl: string;
  /** SQLite search database; absent from packs built before it existed. */
  search?: {
    fileName: string;
    sizeBytes: number;
    sha256: string;
    schemaVersion: number;
    counts: { localities: number; streets: number; places: number };
  };
  searchUrl?: string;
}

export interface MapStyleDescriptor {
  id: string;
  name: string;
  description: string;
  url: string;
}

export type StaticMapFormat = 'svg' | 'png' | 'webp';
