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

export interface OamEnvelope<T> {
  data: T;
  meta?: Record<string, unknown>;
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
  location: LatLng;
  plusCode?: PlusCodePair;
  country?: { code: string; name: string };
  areas?: Array<{ name: string; level: number; localType?: string }>;
  locality?: { name: string; kind: string } | null;
  landmark?: { name: string; category?: string; distanceMeters: number } | null;
  resolution: 'POLYGON' | 'VORONOI' | 'NEAREST';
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
}

export interface EtaResult {
  distanceMeters: number;
  durationSeconds: number;
  departureAt: string;
  arrivalAt: string;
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

export interface IsochroneResult {
  center: LatLng;
  mode: TransportMode;
  contours: Array<{
    minutes: number;
    reachable: boolean;
    polygon: { type: 'Polygon'; coordinates: [number, number][][] } | null;
  }>;
  engine: string;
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
}

export interface TransitStop {
  id: string;
  stopCode: string | null;
  name: string;
  location: LatLng;
  distanceMeters?: number;
}

export interface TransitRoute {
  id: string;
  shortName: string | null;
  longName: string;
  routeType: number;
  color: string | null;
  textColor: string | null;
  agencyName: string | null;
}

export interface TransitItinerary {
  durationSeconds: number;
  transfers: number;
  departureTime: string;
  arrivalTime: string;
  legs: Array<{
    kind: 'walk' | 'transit';
    from: { name: string; location: LatLng; stopId?: string };
    to: { name: string; location: LatLng; stopId?: string };
    durationSeconds: number;
    distanceMeters?: number;
    departureTime?: string;
    arrivalTime?: string;
    headsign?: string | null;
    stopCount?: number;
  }>;
}

export interface MapStyleDescriptor {
  id: string;
  name: string;
  description: string;
  url: string;
}

export type StaticMapFormat = 'svg' | 'png' | 'webp';

export interface ElevationPoint {
  latitude: number;
  longitude: number;
  elevationMeters: number | null;
  source: string;
}

export interface ElevationProfile {
  points: Array<ElevationPoint & { distanceMeters: number }>;
  summary: {
    minMeters: number | null;
    maxMeters: number | null;
    ascentMeters: number;
    descentMeters: number;
    totalDistanceMeters: number;
    maxSlopePercent: number | null;
  };
  source: string;
}

export interface StreetViewImage {
  id: string;
  provider: 'panoramax' | 'mapillary';
  collectionId?: string;
  location: LatLng;
  capturedAt: string | null;
  headingDegrees: number | null;
  isEquirectangular: boolean;
  thumbUrl: string | null;
  imageUrl: string | null;
  distanceMeters: number;
}

export interface GeofenceGeometry {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: unknown;
}

export interface GeofenceItem {
  id: string;
  externalId: string | null;
  name: string;
  description: string | null;
  tags: string[];
  active: boolean;
  dwellSeconds: number;
  webhookUrl: string | null;
  hasWebhookSecret: boolean;
  areaSqm: number | null;
  centroid: LatLng | null;
  geometry: { type: 'MultiPolygon'; coordinates: number[][][][] };
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface GeofenceMatch {
  id: string;
  externalId: string | null;
  name: string;
  tags: string[];
  dwellSeconds: number;
}

export interface GeofenceEventItem {
  id: string;
  geofenceId: string;
  geofenceName: string;
  geofenceExternalId: string | null;
  assetExternalId: string;
  eventType: 'ENTER' | 'EXIT' | 'DWELL';
  location: LatLng;
  webhookStatus: string;
  webhookHttpStatus: number | null;
  webhookError: string | null;
  webhookAttempts: number;
  occurredAt: string;
}

export interface TrackedAssetItem {
  id: string;
  externalId: string;
  name: string | null;
  kind: string;
  location: LatLng | null;
  speedMps: number | null;
  heading: number | null;
  accuracyMeters: number | null;
  insideGeofenceIds: string[];
  metadata: Record<string, unknown> | null;
  lastSeenAt: string | null;
}

export interface AssetHistoryResult {
  asset: {
    externalId: string;
    name: string | null;
    kind: string;
  };
  positions: Array<{
    latitude: number;
    longitude: number;
    speedMps: number | null;
    heading: number | null;
    accuracyMeters: number | null;
    recordedAt: string;
  }>;
}
