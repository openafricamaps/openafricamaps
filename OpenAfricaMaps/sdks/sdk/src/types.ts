export interface LatLng {
  latitude: number;
  longitude: number;
}

/** `{ latitude, longitude }`, `[latitude, longitude]` or `'lat,lng'`. */
export type CoordinateInput =
  | LatLng
  | (readonly [latitude: number, longitude: number] & {
      readonly __order?: 'latitude first';
    })
  | string;

/**
 * GeoJSON order, longitude first, as in every `geometry` of the API.
 *
 * `__order` never exists at run time: it lets TypeScript refuse these pairs
 * where a `CoordinateInput` is expected. A plain `[number, number]` fits both.
 */
export type LngLat = [longitude: number, latitude: number] & {
  readonly __order?: 'longitude first';
};

export type TransportMode =
  'driving' | 'motorcycle' | 'tricycle' | 'truck' | 'walking' | 'cycling';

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

/**
 * What an endpoint says about its answer. Every field is optional: each
 * endpoint sets the ones that apply to it.
 */
export interface OamMeta extends Record<string, unknown> {
  /** Lists: number of items in `data`. */
  count?: number;
  /** Lists: limit applied by the server. */
  limit?: number;
  /** `places()`: pass it as `cursor` to get the next page; null on the last one. */
  nextCursor?: string | null;
  /** `search()`: number of items from each source. */
  counts?: { places: number; addresses: number };
  /** `autocomplete()`: shorter queries always return an empty list. */
  minLength?: number;
  /** `placesAlongRoute()`: corridor half-width applied. */
  bufferMeters?: number;
  /** Batch endpoints. */
  total?: number;
  succeeded?: number;
  failed?: number;
  /** Routing endpoints only; absent when the requested mode was served. */
  modeFallback?: ModeFallback;
  /** `matrix()`: origins × destinations. */
  cells?: number;
  /** `mapMatching()`: a gap between the two means points were discarded. */
  submitted?: number;
  matched?: number;
  confidence?: number | null;
  /** `optimize()`. */
  stops?: number;
  roundtrip?: boolean;
  /** `isochrone()`. */
  center?: LatLng;
  mode?: TransportMode;
  contours?: number[];
  approximate?: boolean;
  engine?: string;
}

/** A data source to credit wherever the data is shown. */
export interface Attribution {
  source: string;
  license: string;
  url?: string;
}

/** Shape of every JSON answer of the API. */
export interface OamEnvelope<T> {
  data: T;
  meta: OamMeta;
  attribution: Attribution[];
  /** Quote it when reporting a problem to the operator of the API. */
  requestId?: string;
}

export interface PlusCodePair {
  global: string;
  local: string;
}

/** `[west, south, east, north]` in degrees. */
export type BoundingBox = [number, number, number, number];

export interface GeocodeAddress {
  houseNumber?: string;
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  city?: string;
  municipality?: string;
  county?: string;
  state?: string;
  country?: string;
  countryCode?: string;
  postcode?: string;
}

export interface GeocodeResultItem {
  /** `local`: the area and locality index; `osm`: streets and places. */
  source: 'local' | 'osm';
  /** `country`, `admin_area`, `locality` or `plus_code`; the OSM type otherwise. */
  type: string;
  id: string | null;
  /** Short label. For a `plus_code` result, the full code. */
  name: string;
  /** Label with its surroundings, e.g. "Rue 14, Hamdallaye, Bamako". */
  displayName?: string;
  /** ISO 3166-1 alpha-2, in either case. */
  countryCode: string | null;
  /** Null for an area whose centre is unknown. */
  location: LatLng | null;
  /** 0 to 1; null for `osm` results, which have no comparable score. */
  confidence: number | null;
  address?: GeocodeAddress;
  /** `autocomplete()` only: where the query matches, in `displayName ?? name`. */
  matchedSubstrings?: Array<{ offset: number; length: number }>;
}

/** One entry per item sent, in the same order. */
export type GeocodeBatchItem =
  | { index: number; ok: true; results: GeocodeResultItem[] }
  | { index: number; ok: false; error: string };

export type ReverseGeocodeBatchItem =
  | { index: number; ok: true; result: ReverseGeocodeResult }
  | { index: number; ok: false; error: string };

export interface SearchResult {
  places: PlaceItem[];
  addresses: GeocodeResultItem[];
}

export interface StreetAddress {
  road?: string;
  houseNumber?: string;
  postcode?: string;
  displayName?: string;
}

export interface ReverseGeocodeResult {
  country: { code: string; name: string };
  /** From the widest area to the deepest one. */
  breadcrumb: Area[];
  locality: {
    id: string;
    name: string;
    kind: string;
    distanceMeters: number;
  } | null;
  /** Best-known place within 500 m. */
  landmark: {
    id: string;
    name: string;
    category: string | null;
    distanceMeters: number;
    /** Where the point is, seen from the landmark; null when they coincide. */
    direction: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW' | null;
  } | null;
  /** Spoken-style address, e.g. "À 40 m au nord de Pharmacie X, Bolibana, Bamako". */
  humanAddress: string;
  plusCode: PlusCodePair;
  resolution: 'POLYGON' | 'VORONOI' | 'NEAREST';
  /** Only with `detail: 'address'`; null when no street is known nearby. */
  address?: StreetAddress | null;
}

export type AddressPartType =
  | 'plus_code'
  | 'street'
  | 'landmark'
  | 'locality'
  | 'area'
  | 'country'
  /** Door or flat number, kept as written. */
  | 'detail'
  | 'unknown';

export interface AddressPart {
  /** As it was written. */
  text: string;
  type: AddressPartType;
  /**
   * `CORRECTED`: found under another spelling, in `name`. `AMBIGUOUS`: several
   * places bear this name. `NOT_CHECKED`: door numbers are on no map.
   */
  status: 'CONFIRMED' | 'CORRECTED' | 'AMBIGUOUS' | 'NOT_FOUND' | 'NOT_CHECKED';
  /** Name on the map. */
  name: string | null;
  location: LatLng | null;
}

export interface AddressValidationResult {
  /** `TO_CONFIRM`: show `suggestedAddress` and ask the person. */
  verdict: 'CONFIRMED' | 'TO_CONFIRM' | 'NOT_FOUND';
  /** What `location` is the position of. */
  precision: AddressPartType | null;
  confirmedParts: number;
  checkedParts: number;
  suggestedAddress: string | null;
  location: LatLng | null;
  /** Same answer as `reverse()`; null outside the installed countries. */
  place: ReverseGeocodeResult | null;
  parts: AddressPart[];
}

export interface PlusCodeResult {
  /** Full code, e.g. "7C4HJXQW+MV". */
  code: string;
  /** Only with `near`: "JXQW+MV", to write next to the name of the town. */
  shortCode: string | null;
  /** Centre of the square. */
  location: LatLng;
  /** [west, south, east, north] */
  bbox: BoundingBox;
}

export interface GeofencePoint extends LatLng {
  id?: string;
}

/** An administrative area (id or slug), a GeoJSON polygon or a circle. */
export type GeofenceZone = { id: string } & (
  | { area: string }
  | { polygon: { type: 'Polygon'; coordinates: LngLat[][] } }
  | {
      center: CoordinateInput;
      /** 5,000 m when omitted; 50,000 at most. */
      radiusMeters?: number;
    }
);

export interface GeofenceResult {
  /** `id` of the point, or its position in the list. */
  point: string;
  /** Ids of the zones that contain it. */
  inside: string[];
  /** Closest zone when it is in none, and the way to its edge. */
  nearest: { zone: string; distanceMeters: number } | null;
}

export interface TimeZoneResult {
  /** IANA name, e.g. "Africa/Bamako". */
  timeZone: string;
  name: string;
  utcOffsetMinutes: number;
  /** Local date and time with its offset. */
  localTime: string;
  country: { code: string; name: string };
}

export interface FleetVehicle {
  id: string;
  start: CoordinateInput;
  /** Back to `start` when omitted. */
  end?: CoordinateInput;
  /** The tour ends at its last stop. */
  openEnd?: boolean;
  /** In the unit of `demand`: parcels, kilos… */
  capacity?: number;
  maxStops?: number;
  /** Leaves at this moment; `departureTime` when omitted. */
  availableFrom?: string | Date;
  availableUntil?: string | Date;
}

export interface FleetStop {
  id: string;
  at: CoordinateInput;
  demand?: number;
  /** Time spent on the spot. */
  serviceSeconds?: number;
  /** Not served before; the vehicle waits. */
  notBefore?: string | Date;
  notAfter?: string | Date;
}

export interface OptimizeFleetRequest {
  vehicles: FleetVehicle[];
  stops: FleetStop[];
  mode?: TransportMode;
  /** Now when omitted. */
  departureTime?: string | Date;
  /** Tours of similar length rather than the shortest total. */
  balance?: boolean;
  /** `false` leaves out the line of each tour, for a faster answer. */
  geometry?: boolean;
}

export interface FleetTour {
  vehicle: string;
  stops: Array<{
    stop: string;
    arrival: string;
    /** Later than the arrival when the vehicle waits for `notBefore`. */
    serviceStart: string;
    departure: string;
    waitingSeconds: number;
  }>;
  /** Sum of the `demand` carried. */
  load: number;
  departure: string;
  end: string;
  /** From departure to end, waits and time on the spot included. */
  durationSeconds: number;
  travelSeconds: number;
  distanceMeters: number;
  /** GeoJSON, so [longitude, latitude]; null with `geometry: false`. */
  geometry: { type: 'LineString'; coordinates: LngLat[] } | null;
}

export interface FleetResult {
  /** Vehicles with at least one stop. */
  tours: FleetTour[];
  /**
   * `UNREACHABLE`: no road. `CAPACITY`: heavier than any vehicle can take.
   * `TIME`: nobody can be there in time. `NO_ROOM`: the vehicles are full.
   */
  unassigned: Array<{
    stop: string;
    reason: 'UNREACHABLE' | 'CAPACITY' | 'TIME' | 'NO_ROOM';
  }>;
  unusedVehicles: string[];
  totals: {
    distanceMeters: number;
    travelSeconds: number;
    durationSeconds: number;
  };
  engine: string;
}

export interface CategoryRef {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
}

export interface Category extends CategoryRef {
  description: string | null;
  parentId: string | null;
}

export interface PlaceItem {
  /** OSM identity: "n123", "w456" or "r789". */
  id: string;
  name: string;
  location: LatLng;
  address: string | null;
  category: CategoryRef | null;
  contact: { phone: string | null; website: string | null };
  /** Raw OSM `opening_hours` value. */
  openingHours: string | null;
  /** Null when the opening hours are unknown. */
  isOpenNow: boolean | null;
  geo: {
    country: { code: string; name: string } | null;
    area: {
      id: string;
      name: string;
      level: number;
      localType: string | null;
    } | null;
    locality: { id: string; name: string; kind: string } | null;
  };
  osm: { type: string; id: number; url: string } | null;
  /** Every OSM tag of the element. */
  tags: Record<string, string>;
  /** Only when the search has a position or a route. */
  distanceMeters?: number;
  /** When this place was last read from OpenStreetMap (ISO 8601). */
  updatedAt: string;
}

export interface Country {
  /** ISO 3166-1 alpha-2, upper case. */
  code: string;
  iso3: string | null;
  name: string;
  status: string;
  /** Date of the OSM data served for this country (ISO 8601). */
  osmDataTimestamp: string | null;
  timezone: string | null;
  defaultLocale: string | null;
  map: { center: LatLng | null; defaultZoom: number | null };
  /** What this country calls each level: "Région", "Département"… */
  levelLabels: Array<{ level: number; singular: string; plural: string }>;
}

export interface Area {
  id: string;
  name: string;
  slug: string;
  /** 1 (widest) to 4. */
  level: number;
  localType: string | null;
  countryCode: string | null;
  parentId: string | null;
}

export interface AreaDetail extends Area {
  /** From the widest area to this one, included. */
  breadcrumb: Area[];
}

export interface Locality {
  id: string;
  name: string;
  slug: string;
  /** CITY, TOWN, VILLAGE, HAMLET, SUBURB, QUARTER or NEIGHBOURHOOD. */
  kind: string;
  countryCode: string | null;
  areaId: string | null;
  location: LatLng | null;
  /** Only with `geometry: true`. GeoJSON, so [longitude, latitude]. */
  boundary?:
    | { type: 'Polygon'; coordinates: LngLat[][] }
    | { type: 'MultiPolygon'; coordinates: LngLat[][][] }
    | null;
  /** True when the boundary is an estimate, not an official one. */
  boundaryIsApproximate?: boolean;
}

export interface PlacesAggregateResult {
  total: number;
  /** Most frequent first; `slug: null` groups places without a category. */
  categories: Array<{
    slug: string | null;
    name: string | null;
    count: number;
  }>;
}

export interface ManeuverLandmark {
  id: string;
  name: string;
  category: string | null;
  distanceMeters: number;
  /** Turn after passing it, just before reaching it, or level with it. */
  position: 'after' | 'before' | 'at';
}

export type ManeuverType =
  | 'depart'
  | 'turn'
  | 'roundabout'
  | 'fork'
  | 'merge'
  | 'ramp'
  | 'continue'
  | 'arrive';

export type ManeuverModifier =
  | 'left'
  | 'right'
  | 'slight left'
  | 'slight right'
  | 'sharp left'
  | 'sharp right'
  | 'straight'
  | 'uturn';

export interface RouteManeuver {
  type: ManeuverType;
  modifier?: ManeuverModifier;
  /** Roundabout exit number, from 1. */
  exit?: number;
  streetName: string | null;
  distanceMeters: number;
  durationSeconds: number;
  location: LatLng;
  /** Set by `navigation()` only. */
  instruction?: string;
  voiceInstruction?: string;
  /** Set by `navigation()` on turns without a street name, when one is known. */
  landmark?: ManeuverLandmark;
  importance: 'critical' | 'important' | 'normal' | 'low';
  /** A second turn, too close to the first to be announced on its own. */
  secondary?: Pick<RouteManeuver, 'type' | 'modifier' | 'streetName'>;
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
  geometry: { type: 'LineString'; coordinates: LngLat[] };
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
  mode: TransportMode;
  origins: LatLng[];
  /** The origins again when no destination was given. */
  destinations: LatLng[];
  /** `durations[i][j]`: seconds from origin i to destination j; null without a road. */
  durations: Array<Array<number | null>>;
  /** Same indices, in metres. */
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
  geometry: { type: 'LineString'; coordinates: LngLat[] };
  /**
   * One entry per continuous stretch: a GPS gap splits the track. `geometry`
   * joins them all, so draw `segments` to avoid a straight line over the gap.
   */
  segments: Array<{
    geometry: { type: 'LineString'; coordinates: LngLat[] };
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
  geometry: { type: 'Polygon'; coordinates: LngLat[][] } | null;
}

export interface IsochroneResult {
  type: 'FeatureCollection';
  features: IsochroneFeature[];
}

export interface OfflinePack {
  id: string;
  name: string;
  countryCode?: string;
  bbox: BoundingBox;
  maxzoom: number;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
  fileName: string;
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

/** Tile addresses, for clients that build their own style. */
export interface MapMetadata {
  stylesUrl: string;
  basemap: {
    /** URL template with `{z}`, `{x}` and `{y}`. */
    tiles: string;
    provider: 'oam' | 'protomaps';
    schema: 'openmaptiles' | 'protomaps-v4';
    maxzoom: number;
    /** Null until the first basemap is built. */
    version: string | null;
    bbox?: BoundingBox;
  };
  /** Administrative boundaries. */
  overlay: { tiles: string; layers: string[] };
  glyphs: string;
  sprites: string;
  /** ISO codes of the countries served. */
  coverage: { countries: string[] };
}

export type ApiFeature =
  | 'places'
  | 'search'
  | 'geocoding'
  | 'batchGeocoding'
  | 'reverseGeocoding'
  | 'plusCodes'
  | 'addressValidation'
  | 'geofencing'
  | 'timeZone'
  | 'routing'
  | 'navigation'
  | 'eta'
  | 'matrix'
  | 'mapMatching'
  | 'routeOptimization'
  | 'nearest'
  | 'isochrone'
  | 'adminAreas'
  | 'vectorTiles'
  | 'staticMaps'
  | 'staticMapsRaster'
  | 'offlineMaps'
  | 'trafficFlow';

export interface Capabilities {
  version: string;
  /** False when the operator switched it off; absent when this server does not know it. */
  features: Partial<Record<ApiFeature, boolean>>;
  /** Travel modes with an engine of their own; absent on older servers. */
  modes?: TransportMode[];
  /**
   * What one request may hold, such as `tourStops` or `batchItems`. The
   * operator can change it; absent on older servers.
   */
  limits?: Record<string, number>;
}

export interface HealthStatus {
  status: string;
  timestamp: string;
}

export type StaticMapFormat = 'svg' | 'png' | 'webp';
