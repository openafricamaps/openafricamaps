import { OamApiError } from './errors';
import { originOf, queryString, startDeadline } from './portable';
import type {
  AddressValidationResult,
  Area,
  AreaDetail,
  AvoidFeature,
  BoundingBox,
  Capabilities,
  Category,
  CoordinateInput,
  Country,
  DirectionsResult,
  EtaResult,
  GeocodeBatchItem,
  GeocodeResultItem,
  FleetResult,
  GeofencePoint,
  GeofenceResult,
  GeofenceZone,
  HealthStatus,
  IsochroneResult,
  Locality,
  MapMatchResult,
  MapMetadata,
  MapStyleDescriptor,
  MatrixResult,
  NearestResult,
  OamEnvelope,
  OfflinePack,
  OptimizeFleetRequest,
  OptimizeResult,
  PlaceItem,
  PlacesAggregateResult,
  PlusCodeResult,
  ReverseGeocodeBatchItem,
  ReverseGeocodeResult,
  SearchResult,
  StaticMapFormat,
  TimeZoneResult,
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
    docs?: string;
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
    // A browser refuses its `fetch` as a method of another object: "Illegal
    // invocation". Without `fetch`, only the methods that build a URL work.
    const fetchImpl = options.fetch ?? globalThis.fetch;
    this.fetchImpl = fetchImpl?.bind(globalThis);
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
    return this.getJson<OamEnvelope<GeocodeResultItem[]>>('/places/geocode', {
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
    return this.postJson<OamEnvelope<GeocodeBatchItem[]>>(
      '/places/geocode/batch',
      {
        items: items.map((item) => ({
          ...item,
          ...(item.at ? { at: toLatLngObject(item.at) } : {}),
        })),
      },
    );
  }

  autocomplete(params: {
    q: string;
    country?: string;
    lang?: string;
    at?: CoordinateInput;
    limit?: number;
    worldwide?: boolean;
  }) {
    return this.getJson<OamEnvelope<GeocodeResultItem[]>>(
      '/places/autocomplete',
      {
        q: params.q,
        country: params.country,
        lang: params.lang,
        at: params.at ? formatCoordinate(params.at) : undefined,
        limit: params.limit,
        worldwide: params.worldwide,
      },
    );
  }

  /** `detail: 'address'` adds the street, in `address`. */
  reverse(at: CoordinateInput, opts?: { detail?: 'address'; lang?: string }) {
    return this.getJson<OamEnvelope<ReverseGeocodeResult>>(
      '/places/geocode/reverse',
      {
        at: formatCoordinate(at),
        detail: opts?.detail,
        language: opts?.lang,
      },
    );
  }

  reverseBatch(points: CoordinateInput[], opts?: { detail?: 'address' }) {
    return this.postJson<OamEnvelope<ReverseGeocodeBatchItem[]>>(
      '/places/geocode/reverse/batch',
      {
        points: points.map((p) => ({
          ...toLatLngObject(p),
          ...(opts?.detail ? { detail: opts.detail } : {}),
        })),
      },
    );
  }

  /** Places and addresses in one call; `limit` applies to each. */
  /**
   * Checks a written address ("Rue 14, Badalabougou, Bamako") piece by piece
   * and proposes a clean version. `near` chooses between places of the same
   * name.
   */
  validateAddress(params: {
    address: string;
    country?: string;
    near?: CoordinateInput;
  }) {
    return this.getJson<OamEnvelope<AddressValidationResult>>(
      '/places/address-validation',
      {
        address: params.address,
        country: params.country,
        near: params.near ? formatCoordinate(params.near) : undefined,
      },
    );
  }

  /**
   * Plus Code of a position. With `near`, the answer also has the short code
   * to write next to the name of that town. `length: 11` marks a square of 3 m
   * instead of 14 m.
   */
  encodePlusCode(
    at: CoordinateInput,
    opts?: { near?: CoordinateInput; length?: 10 | 11 },
  ) {
    return this.getJson<OamEnvelope<PlusCodeResult>>('/places/plus-codes', {
      at: formatCoordinate(at),
      near: opts?.near ? formatCoordinate(opts.near) : undefined,
      length: opts?.length,
    });
  }

  /** Position of a Plus Code. A short code needs `near`. */
  decodePlusCode(code: string, opts?: { near?: CoordinateInput }) {
    return this.getJson<OamEnvelope<PlusCodeResult>>('/places/plus-codes', {
      code,
      near: opts?.near ? formatCoordinate(opts.near) : undefined,
    });
  }

  search(params: {
    q: string;
    country?: string;
    /** Nearest places first, and closer addresses preferred. */
    near?: CoordinateInput;
    /** Keeps the places within this distance; needs `near`. */
    radiusMeters?: number;
    limit?: number;
    /** Also search addresses outside the default country. */
    worldwide?: boolean;
    /** @deprecated Use `near`, the name `places()` and the API use. */
    at?: CoordinateInput;
  }) {
    const near = params.near ?? params.at;
    return this.getJson<OamEnvelope<SearchResult>>('/places/search', {
      q: params.q,
      country: params.country,
      near: near ? formatCoordinate(near) : undefined,
      radius: params.radiusMeters,
      limit: params.limit,
      worldwide: params.worldwide,
    });
  }

  // ── Places & Geography ────────────────────────────────────────────────────

  /** One page of places; the next one starts at `meta.nextCursor`. */
  places(params?: {
    country?: string;
    /** Area id; the areas it contains are included. */
    area?: string;
    /** Locality id. */
    locality?: string;
    q?: string;
    /** Category slug, see `categories()`. */
    category?: string;
    /** Origin of the places; `custom` keeps only those added by the operator. */
    source?: 'osm' | 'custom' | 'overture';
    near?: CoordinateInput;
    /** Needs `near`. */
    radiusMeters?: number;
    bbox?: Readonly<BoundingBox>;
    openNow?: boolean;
    limit?: number;
    cursor?: string;
  }) {
    return this.getJson<OamEnvelope<PlaceItem[]>>('/places', {
      country: params?.country,
      area: params?.area,
      locality: params?.locality,
      q: params?.q,
      category: params?.category,
      source: params?.source,
      near: params?.near ? formatCoordinate(params.near) : undefined,
      radius: params?.radiusMeters,
      bbox: params?.bbox?.join(','),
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
    return this.getJson<OamEnvelope<Category[]>>('/places/categories');
  }

  placesAlongRoute(params: {
    coordinates?: Array<[number, number]>;
    route?: { type: 'LineString'; coordinates: Array<[number, number]> };
    bufferMeters?: number;
    category?: string;
    q?: string;
    openNow?: boolean;
    limit?: number;
  }) {
    const route = params.route ?? {
      type: 'LineString' as const,
      coordinates: params.coordinates ?? [],
    };
    return this.postJson<OamEnvelope<PlaceItem[]>>('/places/along-route', {
      route,
      ...(params.bufferMeters !== undefined
        ? { bufferMeters: params.bufferMeters }
        : {}),
      ...(params.category !== undefined ? { category: params.category } : {}),
      ...(params.q !== undefined ? { q: params.q } : {}),
      ...(params.openNow !== undefined ? { openNow: params.openNow } : {}),
      ...(params.limit !== undefined ? { limit: params.limit } : {}),
    });
  }

  /** Counts places by category inside a polygon, or around a center. */
  aggregatePlaces(
    params: (
      | { polygon: { type: 'Polygon'; coordinates: [number, number][][] } }
      | { center: CoordinateInput; radiusMeters?: number }
    ) & { categories?: string[] },
  ) {
    const zone =
      'polygon' in params
        ? { polygon: params.polygon }
        : {
            center: toLatLngObject(params.center),
            radiusMeters: params.radiusMeters,
          };
    return this.postJson<OamEnvelope<PlacesAggregateResult>>(
      '/places/aggregate',
      { ...zone, categories: params.categories },
    );
  }

  countries() {
    return this.getJson<OamEnvelope<Country[]>>('/regions/countries');
  }

  country(iso2: string) {
    return this.getJson<OamEnvelope<Country>>(
      `/regions/countries/${encodeURIComponent(iso2)}`,
    );
  }

  /** Administrative areas of a country, widest first. */
  areas(
    iso2: string,
    opts?: {
      /** 1 (widest) to 4. */
      level?: number;
      /** Id of the area that directly contains them. */
      parent?: string;
      q?: string;
      limit?: number;
    },
  ) {
    return this.getJson<OamEnvelope<Area[]>>(
      `/regions/countries/${encodeURIComponent(iso2)}/areas`,
      {
        level: opts?.level,
        parent: opts?.parent,
        q: opts?.q,
        limit: opts?.limit,
      },
    );
  }

  /** One area, with the areas that contain it. */
  area(idOrSlug: string) {
    return this.getJson<OamEnvelope<AreaDetail>>(
      `/regions/areas/${encodeURIComponent(idOrSlug)}`,
    );
  }

  /**
   * Zones that contain each point: administrative areas, polygons or circles.
   * Nothing is stored; send the zones with the points. Up to 100 points and
   * 50 zones.
   */
  geofence(params: { points: GeofencePoint[]; zones: GeofenceZone[] }) {
    return this.postJson<OamEnvelope<GeofenceResult[]>>('/regions/geofence', {
      points: params.points,
      zones: params.zones.map((zone) =>
        'center' in zone
          ? { ...zone, center: toLatLngObject(zone.center) }
          : zone,
      ),
    });
  }

  /** Time zone and local time of a place, now or at `time`. */
  timeZone(
    at: CoordinateInput,
    opts?: { time?: string | Date; lang?: string },
  ) {
    const time = opts?.time;
    return this.getJson<OamEnvelope<TimeZoneResult>>('/regions/timezone', {
      at: formatCoordinate(at),
      time: time instanceof Date ? time.toISOString() : time,
      language: opts?.lang,
    });
  }

  /** Cities, villages and neighbourhoods. */
  localities(params?: {
    country?: string;
    /** Exact names come first, then those that begin with it. */
    q?: string;
    /** One kind or several separated by commas, e.g. `QUARTER,SUBURB`. */
    kind?: string;
    /** Area id; the areas it contains are included. */
    area?: string;
    limit?: number;
    /** Adds `boundary`, and leaves out localities without one. Heavy. */
    geometry?: boolean;
  }) {
    return this.getJson<OamEnvelope<Locality[]>>('/regions/localities', {
      country: params?.country,
      q: params?.q,
      kind: params?.kind,
      area: params?.area,
      limit: params?.limit,
      geometry: params?.geometry,
    });
  }

  /** One locality, by the `id` that `localities()` or `reverse()` gave. */
  locality(
    id: string,
    opts?: {
      /** Adds `boundary`, `null` when none is known. */
      geometry?: boolean;
    },
  ) {
    return this.getJson<OamEnvelope<Locality>>(
      `/regions/localities/${encodeURIComponent(id)}`,
      { geometry: opts?.geometry },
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
      return this.postJson<OamEnvelope<DirectionsResult>>(
        '/routes/directions',
        {
          waypoints: [params.from, ...params.via, params.to].map(
            toLatLngObject,
          ),
          mode: params.mode,
          alternatives: params.alternatives,
          avoid: params.avoid,
          departure_time: params.departureTime,
        },
      );
    }
    return this.getJson<OamEnvelope<DirectionsResult>>('/routes/directions', {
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
    /** Named in the arrival instruction. */
    destinationName?: string;
  }) {
    return this.getJson<OamEnvelope<DirectionsResult>>('/routes/navigation', {
      from: formatCoordinate(params.from),
      to: formatCoordinate(params.to),
      mode: params.mode,
      language: params.lang,
      avoid: params.avoid?.join(','),
      departure_time: params.departureTime,
      destination_name: params.destinationName,
    });
  }

  eta(params: {
    from: CoordinateInput;
    to: CoordinateInput;
    mode?: TransportMode;
    departAt?: string;
    avoid?: AvoidFeature[];
  }) {
    return this.getJson<OamEnvelope<EtaResult>>('/routes/eta', {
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
    /** Now when omitted. Counts when the service has rush hours. */
    departureTime?: string;
  }) {
    return this.getJson<OamEnvelope<MatrixResult>>('/routes/matrix', {
      origins: params.origins.map(formatCoordinate).join(';'),
      destinations: params.destinations?.map(formatCoordinate).join(';'),
      mode: params.mode,
      departure_time: params.departureTime,
    });
  }

  /**
   * GPS track placed on the roads: 2 to 100 points, in the order of the trip.
   * One point per second is enough for the engine and the others are left out:
   * `meta.matched` against `meta.submitted` tells how many.
   */
  mapMatching(params: {
    path: Array<
      | CoordinateInput
      | {
          location: CoordinateInput;
          /** Unix time in seconds, not milliseconds; for all the points or none. */
          timestamp?: number;
          /** Accuracy given by the GPS. */
          accuracyMeters?: number;
        }
    >;
    mode?: TransportMode;
  }) {
    return this.postJson<OamEnvelope<MapMatchResult>>('/routes/map-matching', {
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

  /** Best order for a tour of up to 50 stops, and the way through them. */
  optimize(params: {
    waypoints: CoordinateInput[];
    mode?: TransportMode;
    /** Comes back to its start, unless `false`. */
    roundtrip?: boolean;
    source?: 'any' | 'first';
    destination?: 'any' | 'last';
    /**
     * Stops that must come before others, as indices of `waypoints`:
     * `[[1, 2]]` passes by waypoint 1, the pickup, before waypoint 2, its
     * delivery.
     */
    before?: ReadonlyArray<readonly [number, number]>;
    /** Now when omitted. Counts when the service has rush hours. */
    departureTime?: string;
  }) {
    return this.postJson<OamEnvelope<OptimizeResult>>('/routes/optimize', {
      waypoints: params.waypoints.map(toLatLngObject),
      mode: params.mode,
      departure_time: params.departureTime,
      roundtrip: params.roundtrip,
      source: params.source,
      destination: params.destination,
      before: params.before,
    });
  }

  /**
   * Shares stops between several drivers: who serves what, in which order,
   * within capacities and hours. Up to 20 vehicles and 80 stops.
   */
  optimizeFleet(params: OptimizeFleetRequest) {
    const moment = (time?: string | Date) =>
      time instanceof Date ? time.toISOString() : time;
    return this.postJson<OamEnvelope<FleetResult>>('/routes/optimize/fleet', {
      ...params,
      departureTime: moment(params.departureTime),
      vehicles: params.vehicles.map((vehicle) => ({
        ...vehicle,
        start: toLatLngObject(vehicle.start),
        end: vehicle.end && toLatLngObject(vehicle.end),
        availableFrom: moment(vehicle.availableFrom),
        availableUntil: moment(vehicle.availableUntil),
      })),
      stops: params.stops.map(({ at, ...stop }) => ({
        ...stop,
        ...toLatLngObject(at),
        notBefore: moment(stop.notBefore),
        notAfter: moment(stop.notAfter),
      })),
    });
  }

  nearest(
    at: CoordinateInput,
    opts?: { mode?: TransportMode; number?: number },
  ) {
    return this.getJson<OamEnvelope<NearestResult>>('/routes/nearest', {
      at: formatCoordinate(at),
      mode: opts?.mode,
      number: opts?.number,
    });
  }

  isochrone(params: {
    center: CoordinateInput;
    contours: number[];
    mode?: TransportMode;
    /** Now when omitted. Counts when the service has rush hours. */
    departureTime?: string;
  }) {
    return this.getJson<OamEnvelope<IsochroneResult>>('/routes/isochrone', {
      center: formatCoordinate(params.center),
      contours: params.contours.join(','),
      mode: params.mode,
      departure_time: params.departureTime,
    });
  }

  // ── Maps & Offline ────────────────────────────────────────────────────────

  mapStyles() {
    return this.getJson<OamEnvelope<MapStyleDescriptor[]>>('/maps/styles');
  }

  mapMetadata() {
    return this.getJson<OamEnvelope<MapMetadata>>('/maps/metadata');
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
    return this.buildUrl('/maps/tiles/basemap.pmtiles', { key: this.apiKey });
  }

  /** Self-hosted legal & data attribution page (`/legal`). */
  legalUrl(): string {
    return `${originOf(this.baseUrl)}/legal`;
  }

  offlinePacks() {
    return this.getJson<OamEnvelope<OfflinePack[]>>('/maps/offline/packs');
  }

  offlinePackDownloadUrl(id: string): string {
    return this.buildUrl(
      `/maps/offline/packs/${encodeURIComponent(id)}/download`,
      {
        key: this.apiKey,
      },
    );
  }

  /** SQLite search database of a pack (see `searchUrl` in `offlinePacks()`). */
  offlinePackSearchUrl(id: string): string {
    return this.buildUrl(
      `/maps/offline/packs/${encodeURIComponent(id)}/search`,
      {
        key: this.apiKey,
      },
    );
  }

  // ── Service ───────────────────────────────────────────────────────────────

  /** What this server can do; needs no key. */
  capabilities() {
    return this.getJson<OamEnvelope<Capabilities>>('/capabilities');
  }

  /** Whether the API answers; needs no key. */
  health() {
    return this.getJson<OamEnvelope<HealthStatus>>('/health');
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

  private buildUrl(
    path: string,
    query?: Record<string, string | number | boolean | undefined>,
  ): string {
    return `${this.baseUrl}${path}${queryString(query ?? {})}`;
  }

  private async request<T>(
    method: 'GET' | 'POST',
    url: string,
    body?: unknown,
  ): Promise<T> {
    const headers: Record<string, string> = {};
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const deadline = startDeadline(this.timeoutMs);
      let response: Response;
      let refusal: ApiErrorPayload | null = null;
      try {
        response = await this.fetchImpl(url, {
          method,
          headers,
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
          signal: deadline.signal,
        });
        if (response.ok) return (await response.json()) as T;
        try {
          refusal = (await response.json()) as ApiErrorPayload | null;
        } catch {
          // Non-JSON error body
        }
      } catch (error) {
        throw deadline.explain(error);
      } finally {
        deadline.clear();
      }

      if (
        (response.status === 429 || response.status === 503) &&
        attempt < this.maxRetries
      ) {
        const retryAfter = Number.parseInt(
          response.headers.get('retry-after') ?? '',
          10,
        );
        const delayMs =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 10_000)
            : 200 * 2 ** attempt;
        await sleep(delayMs);
        continue;
      }

      const error = refusal?.error;
      throw new OamApiError(
        error?.code ?? `HTTP_${response.status}`,
        error?.message ?? `Request failed with HTTP ${response.status}`,
        response.status,
        error?.field,
        error?.requestId,
        error?.docs,
      );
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
