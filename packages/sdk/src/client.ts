import { OamApiError } from './errors';
import type {
  AssetHistoryResult,
  AvoidFeature,
  CoordinateInput,
  DirectionsResult,
  ElevationPoint,
  ElevationProfile,
  EtaResult,
  GeocodeResultItem,
  GeofenceEventItem,
  GeofenceGeometry,
  GeofenceItem,
  GeofenceMatch,
  IsochroneResult,
  MapMatchResult,
  MapStyleDescriptor,
  MatrixResult,
  NearestResult,
  OamEnvelope,
  OfflinePack,
  OptimizeResult,
  PlaceItem,
  ReverseGeocodeResult,
  StaticMapFormat,
  StreetViewImage,
  TrackedAssetItem,
  TransitItinerary,
  TransitRoute,
  TransitStop,
  TransportMode,
} from './types';

export interface OamClientOptions {
  baseUrl: string;
  apiKey?: string;
  timeoutMs?: number;
  maxRetries?: number;
  fetch?: typeof fetch;
}

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    field?: string;
    requestId?: string;
  };
}

export function formatCoordinate(input: CoordinateInput): string {
  if (typeof input === 'string') return input.trim();
  if (Array.isArray(input)) return `${input[0]},${input[1]}`;
  const pt = input as { latitude: number; longitude: number };
  return `${pt.latitude},${pt.longitude}`;
}

export function toLatLngObject(input: CoordinateInput): {
  latitude: number;
  longitude: number;
} {
  if (typeof input === 'string') {
    const [latStr, lngStr] = input.split(',').map((s) => s.trim());
    return { latitude: Number(latStr), longitude: Number(lngStr) };
  }
  if (Array.isArray(input)) {
    return { latitude: Number(input[0]), longitude: Number(input[1]) };
  }
  const pt = input as { latitude: number; longitude: number };
  return { latitude: pt.latitude, longitude: pt.longitude };
}

export class OamClient {
  readonly baseUrl: string;
  readonly apiKey?: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OamClientOptions) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl);
    this.apiKey = options.apiKey?.trim() || undefined;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxRetries = options.maxRetries ?? 2;
    this.fetchImpl = options.fetch ?? globalThis.fetch;
  }

  // ── Geocoding & Search ────────────────────────────────────────────────────

  geocode(params: {
    q: string;
    country?: string;
    lang?: string;
    at?: CoordinateInput;
    limit?: number;
    worldwide?: boolean;
  }) {
    return this.getJson<OamEnvelope<GeocodeResultItem[]>>('/geocode', {
      q: params.q,
      country: params.country,
      lang: params.lang,
      at: params.at ? formatCoordinate(params.at) : undefined,
      limit: params.limit,
      worldwide: params.worldwide,
    });
  }

  geocodeBatch(
    items: Array<{
      q: string;
      country?: string;
      lang?: string;
      at?: CoordinateInput;
      limit?: number;
    }>,
  ) {
    return this.postJson<
      OamEnvelope<Array<{ query: string; results: GeocodeResultItem[]; error?: string }>>
    >('/geocode/batch', {
      items: items.map((item) => ({
        ...item,
        ...(item.at ? { at: toLatLngObject(item.at) } : {}),
      })),
    });
  }

  autocomplete(params: {
    q: string;
    country?: string;
    lang?: string;
    at?: CoordinateInput;
    limit?: number;
  }) {
    return this.getJson<OamEnvelope<GeocodeResultItem[]>>(
      '/geocode/autocomplete',
      {
        q: params.q,
        country: params.country,
        lang: params.lang,
        at: params.at ? formatCoordinate(params.at) : undefined,
        limit: params.limit,
      },
    );
  }

  reverse(at: CoordinateInput, opts?: { detail?: 'address'; lang?: string }) {
    return this.getJson<OamEnvelope<ReverseGeocodeResult>>('/geocode/reverse', {
      at: formatCoordinate(at),
      detail: opts?.detail,
      lang: opts?.lang,
    });
  }

  reverseBatch(
    points: CoordinateInput[],
    opts?: { detail?: 'address' },
  ) {
    return this.postJson<
      OamEnvelope<Array<{ result: ReverseGeocodeResult | null; error?: string }>>
    >('/geocode/reverse/batch', {
      points: points.map((p) => ({
        ...toLatLngObject(p),
        ...(opts?.detail ? { detail: opts.detail } : {}),
      })),
    });
  }

  search(params: {
    q: string;
    country?: string;
    at?: CoordinateInput;
    limit?: number;
  }) {
    return this.getJson<
      OamEnvelope<{ places: PlaceItem[]; addresses: GeocodeResultItem[] }>
    >('/search', {
      q: params.q,
      country: params.country,
      at: params.at ? formatCoordinate(params.at) : undefined,
      limit: params.limit,
    });
  }

  // ── Places & Geography ────────────────────────────────────────────────────

  places(params?: {
    country?: string;
    q?: string;
    category?: string;
    near?: CoordinateInput;
    radiusMeters?: number;
    openNow?: boolean;
    limit?: number;
    cursor?: string;
  }) {
    return this.getJson<OamEnvelope<PlaceItem[]>>('/places', {
      country: params?.country,
      q: params?.q,
      category: params?.category,
      near: params?.near ? formatCoordinate(params.near) : undefined,
      radius: params?.radiusMeters,
      openNow: params?.openNow,
      limit: params?.limit,
      cursor: params?.cursor,
    });
  }

  place(id: string) {
    return this.getJson<OamEnvelope<PlaceItem>>(
      `/places/${encodeURIComponent(id)}`,
    );
  }

  categories() {
    return this.getJson<OamEnvelope<Array<{ slug: string; name: string }>>>(
      '/places/categories',
    );
  }

  placesAlongRoute(params: {
    coordinates: Array<[number, number]>;
    bufferMeters?: number;
    category?: string;
    q?: string;
    openNow?: boolean;
    limit?: number;
  }) {
    return this.postJson<OamEnvelope<PlaceItem[]>>(
      '/places/along-route',
      params,
    );
  }

  countries() {
    return this.getJson<OamEnvelope<Record<string, unknown>[]>>('/countries');
  }

  country(iso2: string) {
    return this.getJson<OamEnvelope<Record<string, unknown>>>(
      `/countries/${encodeURIComponent(iso2)}`,
    );
  }

  areas(iso2: string, opts?: { level?: number; limit?: number }) {
    return this.getJson<OamEnvelope<Record<string, unknown>[]>>(
      `/countries/${encodeURIComponent(iso2)}/areas`,
      { level: opts?.level, limit: opts?.limit },
    );
  }

  localities(params?: {
    country?: string;
    q?: string;
    kind?: string;
    limit?: number;
  }) {
    return this.getJson<OamEnvelope<Record<string, unknown>[]>>(
      '/localities',
      params,
    );
  }

  // ── Routing & Navigation ──────────────────────────────────────────────────

  directions(params: {
    from: CoordinateInput;
    to: CoordinateInput;
    via?: CoordinateInput[];
    mode?: TransportMode;
    alternatives?: boolean;
    avoid?: AvoidFeature[];
    departureTime?: string;
  }) {
    if (params.via && params.via.length > 0) {
      return this.postJson<OamEnvelope<DirectionsResult>>('/directions', {
        waypoints: [params.from, ...params.via, params.to].map(toLatLngObject),
        mode: params.mode,
        alternatives: params.alternatives,
        avoid: params.avoid,
        departure_time: params.departureTime,
      });
    }
    return this.getJson<OamEnvelope<DirectionsResult>>('/directions', {
      from: formatCoordinate(params.from),
      to: formatCoordinate(params.to),
      mode: params.mode,
      alternatives: params.alternatives,
      avoid: params.avoid?.join(','),
      departure_time: params.departureTime,
    });
  }

  navigation(params: {
    from: CoordinateInput;
    to: CoordinateInput;
    mode?: TransportMode;
    lang?: string;
    avoid?: AvoidFeature[];
    departureTime?: string;
  }) {
    return this.getJson<OamEnvelope<DirectionsResult>>('/navigation', {
      from: formatCoordinate(params.from),
      to: formatCoordinate(params.to),
      mode: params.mode,
      lang: params.lang,
      avoid: params.avoid?.join(','),
      departure_time: params.departureTime,
    });
  }

  eta(params: {
    from: CoordinateInput;
    to: CoordinateInput;
    mode?: TransportMode;
    departAt?: string;
    avoid?: AvoidFeature[];
  }) {
    return this.getJson<OamEnvelope<EtaResult>>('/eta', {
      from: formatCoordinate(params.from),
      to: formatCoordinate(params.to),
      mode: params.mode,
      depart_at: params.departAt,
      avoid: params.avoid?.join(','),
    });
  }

  matrix(params: {
    origins: CoordinateInput[];
    destinations?: CoordinateInput[];
    mode?: TransportMode;
  }) {
    return this.getJson<OamEnvelope<MatrixResult>>('/matrix', {
      origins: params.origins.map(formatCoordinate).join(';'),
      destinations: params.destinations
        ?.map(formatCoordinate)
        .join(';'),
      mode: params.mode,
    });
  }

  mapMatching(params: {
    path: Array<
      | CoordinateInput
      | { location: CoordinateInput; timestamp?: number; accuracyMeters?: number }
    >;
    mode?: TransportMode;
  }) {
    return this.postJson<OamEnvelope<MapMatchResult>>('/map-matching', {
      mode: params.mode,
      path: params.path.map((p) => {
        if (typeof p === 'string') return toLatLngObject(p);
        if (Array.isArray(p)) {
          return toLatLngObject(p as readonly [number, number]);
        }
        if ('location' in p) {
          return {
            ...toLatLngObject(p.location),
            timestamp: p.timestamp,
            accuracyMeters: p.accuracyMeters,
          };
        }
        return toLatLngObject(p as CoordinateInput);
      }),
    });
  }

  optimize(params: {
    waypoints: CoordinateInput[];
    mode?: TransportMode;
    roundtrip?: boolean;
    source?: 'any' | 'first';
    destination?: 'any' | 'last';
  }) {
    return this.postJson<OamEnvelope<OptimizeResult>>('/optimize', {
      waypoints: params.waypoints.map(toLatLngObject),
      mode: params.mode,
      roundtrip: params.roundtrip,
      source: params.source,
      destination: params.destination,
    });
  }

  nearest(at: CoordinateInput, opts?: { mode?: TransportMode; number?: number }) {
    return this.getJson<OamEnvelope<NearestResult>>('/nearest', {
      at: formatCoordinate(at),
      mode: opts?.mode,
      number: opts?.number,
    });
  }

  isochrone(params: {
    center: CoordinateInput;
    contours: number[];
    mode?: TransportMode;
  }) {
    return this.getJson<OamEnvelope<IsochroneResult>>('/isochrone', {
      center: formatCoordinate(params.center),
      contours: params.contours.join(','),
      mode: params.mode,
    });
  }

  // ── Maps & Offline ────────────────────────────────────────────────────────

  mapStyles() {
    return this.getJson<OamEnvelope<MapStyleDescriptor[]>>('/maps/styles');
  }

  mapMetadata() {
    return this.getJson<OamEnvelope<Record<string, unknown>>>('/maps/metadata');
  }

  styleUrl(styleId = 'light', opts?: { lang?: string }): string {
    return this.buildUrl(`/maps/styles/${encodeURIComponent(styleId)}`, {
      lang: opts?.lang,
      key: this.apiKey,
    });
  }

  staticMapUrl(params: {
    center: CoordinateInput;
    zoom?: number;
    size?: string;
    theme?: 'light' | 'dark';
    format?: StaticMapFormat;
    scale?: 1 | 2;
    quality?: number;
    markers?: string[];
    path?: CoordinateInput[];
  }): string {
    return this.buildUrl('/maps/static', {
      center: formatCoordinate(params.center),
      zoom: params.zoom,
      size: params.size,
      theme: params.theme,
      format: params.format,
      scale: params.scale,
      quality: params.quality,
      markers: params.markers?.join('|'),
      path: params.path?.map(formatCoordinate).join(';'),
      key: this.apiKey,
    });
  }

  pmtilesUrl(): string {
    return this.buildUrl('/tiles/basemap.pmtiles', { key: this.apiKey });
  }

  offlinePacks() {
    return this.getJson<OamEnvelope<OfflinePack[]>>('/offline/packs');
  }

  offlinePackDownloadUrl(id: string): string {
    return this.buildUrl(`/offline/packs/${encodeURIComponent(id)}/download`, {
      key: this.apiKey,
    });
  }

  // ── Transit ───────────────────────────────────────────────────────────────

  transitStops(params: {
    at?: CoordinateInput;
    radiusMeters?: number;
    q?: string;
    country?: string;
    limit?: number;
  }) {
    return this.getJson<OamEnvelope<TransitStop[]>>('/transit/stops', {
      at: params.at ? formatCoordinate(params.at) : undefined,
      radius: params.radiusMeters,
      q: params.q,
      country: params.country,
      limit: params.limit,
    });
  }

  transitRoutes(params?: { country?: string; type?: number; limit?: number }) {
    return this.getJson<OamEnvelope<TransitRoute[]>>('/transit/routes', params);
  }

  transitPlan(params: {
    from: CoordinateInput;
    to: CoordinateInput;
    departAt?: string;
    maxWalkMeters?: number;
    limit?: number;
  }) {
    return this.getJson<OamEnvelope<TransitItinerary[]>>('/transit/plan', {
      from: formatCoordinate(params.from),
      to: formatCoordinate(params.to),
      depart_at: params.departAt,
      max_walk_meters: params.maxWalkMeters,
      limit: params.limit,
    });
  }

  capabilities() {
    return this.getJson<OamEnvelope<Record<string, unknown>>>('/capabilities');
  }

  // ── Elevation, Street View, Geofencing & Tracking ─────────────────────────

  elevation(locations: CoordinateInput[]) {
    return this.getJson<OamEnvelope<ElevationPoint[]>>('/elevation', {
      locations: locations.map(formatCoordinate).join(';'),
    });
  }

  elevationProfile(params: {
    path: CoordinateInput[];
    sampleDistanceMeters?: number;
  }) {
    return this.postJson<OamEnvelope<ElevationProfile>>('/elevation/profile', {
      path: params.path.map(toLatLngObject),
      sampleDistanceMeters: params.sampleDistanceMeters,
    });
  }

  streetViewNearby(params: {
    at: CoordinateInput;
    radiusMeters?: number;
    limit?: number;
    heading?: number;
    provider?: 'panoramax' | 'mapillary';
  }) {
    return this.getJson<OamEnvelope<StreetViewImage[]>>('/street-view/nearby', {
      at: formatCoordinate(params.at),
      radius: params.radiusMeters,
      limit: params.limit,
      heading: params.heading,
      provider: params.provider,
    });
  }

  streetViewImage(
    provider: 'panoramax' | 'mapillary',
    id: string,
    opts?: { collection?: string },
  ) {
    return this.getJson<OamEnvelope<StreetViewImage>>(
      `/street-view/images/${encodeURIComponent(provider)}/${encodeURIComponent(id)}`,
      { collection: opts?.collection },
    );
  }

  geofences(params?: {
    active?: boolean;
    tag?: string;
    bbox?: string;
    limit?: number;
  }) {
    return this.getJson<OamEnvelope<GeofenceItem[]>>('/geofences', params);
  }

  createGeofence(params: {
    externalId?: string;
    name: string;
    description?: string;
    tags?: string[];
    active?: boolean;
    dwellSeconds?: number;
    webhookUrl?: string;
    webhookSecret?: string;
    metadata?: Record<string, unknown>;
    geometry: GeofenceGeometry;
  }) {
    return this.postJson<OamEnvelope<GeofenceItem>>('/geofences', params);
  }

  updateGeofence(
    id: string,
    params: Partial<{
      name: string;
      description: string | null;
      tags: string[];
      active: boolean;
      dwellSeconds: number;
      webhookUrl: string | null;
      webhookSecret: string | null;
      metadata: Record<string, unknown> | null;
      geometry: GeofenceGeometry;
    }>,
  ) {
    return this.patchJson<OamEnvelope<GeofenceItem>>(
      `/geofences/${encodeURIComponent(id)}`,
      params,
    );
  }

  deleteGeofence(id: string) {
    return this.deleteJson<OamEnvelope<{ deleted: true; id: string }>>(
      `/geofences/${encodeURIComponent(id)}`,
    );
  }

  checkGeofence(at: CoordinateInput, opts?: { tags?: string[] }) {
    return this.getJson<OamEnvelope<GeofenceMatch[]>>('/geofences/check', {
      at: formatCoordinate(at),
      tags: opts?.tags?.join(','),
    });
  }

  geofenceEvents(params?: {
    geofenceId?: string;
    assetExternalId?: string;
    eventType?: 'ENTER' | 'EXIT' | 'DWELL';
    limit?: number;
  }) {
    return this.getJson<OamEnvelope<GeofenceEventItem[]>>(
      '/geofences/events',
      params,
    );
  }

  recordPositions(
    positions: Array<{
      externalId: string;
      name?: string;
      kind?: string;
      latitude: number;
      longitude: number;
      speedMps?: number;
      heading?: number;
      accuracyMeters?: number;
      metadata?: Record<string, unknown>;
      recordedAt?: string;
    }>,
  ) {
    return this.postJson<
      OamEnvelope<
        Array<{
          externalId: string;
          location: { latitude: number; longitude: number };
          insideGeofenceIds: string[];
          events: Array<{
            eventId: string;
            geofenceId: string;
            geofenceName: string;
            eventType: 'ENTER' | 'EXIT' | 'DWELL';
            occurredAt: string;
          }>;
        }>
      >
    >('/tracking/positions', { positions });
  }

  trackedAssets(params?: {
    externalId?: string;
    kind?: string;
    insideGeofenceId?: string;
    limit?: number;
  }) {
    return this.getJson<OamEnvelope<TrackedAssetItem[]>>(
      '/tracking/assets',
      params,
    );
  }

  assetHistory(
    externalId: string,
    params?: { since?: string; until?: string; limit?: number },
  ) {
    return this.getJson<OamEnvelope<AssetHistoryResult>>(
      `/tracking/assets/${encodeURIComponent(externalId)}/history`,
      params,
    );
  }

  trackingStreamUrl(params?: {
    assetExternalId?: string;
    geofenceId?: string;
  }): string {
    return this.buildUrl('/tracking/stream', {
      assetExternalId: params?.assetExternalId,
      geofenceId: params?.geofenceId,
      key: this.apiKey,
    });
  }

  // ── Transport ─────────────────────────────────────────────────────────────

  private getJson<T>(
    path: string,
    query?: Record<string, string | number | boolean | undefined>,
  ): Promise<T> {
    return this.request<T>('GET', this.buildUrl(path, query));
  }

  private postJson<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('POST', this.buildUrl(path), body);
  }

  private patchJson<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('PATCH', this.buildUrl(path), body);
  }

  private deleteJson<T>(path: string): Promise<T> {
    return this.request<T>('DELETE', this.buildUrl(path));
  }

  private buildUrl(
    path: string,
    query?: Record<string, string | number | boolean | undefined>,
  ): string {
    const url = new URL(`${this.baseUrl}${path}`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
      }
    }
    return url.toString();
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    body?: unknown,
  ): Promise<T> {
    const headers: Record<string, string> = {};
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const response = await this.fetchImpl(url, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (response.ok) {
        return (await response.json()) as T;
      }

      if (
        (response.status === 429 || response.status === 503) &&
        attempt < this.maxRetries
      ) {
        const retryAfter = Number.parseInt(
          response.headers.get('retry-after') ?? '',
          10,
        );
        const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 10_000)
          : 200 * 2 ** attempt;
        await sleep(delayMs);
        continue;
      }

      let code = `HTTP_${response.status}`;
      let message = `Request failed with HTTP ${response.status}`;
      let field: string | undefined;
      let requestId: string | undefined;
      try {
        const errPayload = (await response.json()) as ApiErrorPayload;
        if (errPayload?.error) {
          code = errPayload.error.code ?? code;
          message = errPayload.error.message ?? message;
          field = errPayload.error.field;
          requestId = errPayload.error.requestId;
        }
      } catch {
        // Non-JSON error body
      }
      throw new OamApiError(code, message, response.status, field, requestId);
    }

    throw new OamApiError('RETRY_EXHAUSTED', 'Retries exhausted.', 503);
  }
}

function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  return trimmed.endsWith('/v1') ? trimmed : `${trimmed}/v1`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
