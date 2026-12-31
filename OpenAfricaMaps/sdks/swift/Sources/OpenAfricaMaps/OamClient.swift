import Foundation

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

/// Calls the OpenAfricaMaps API.
///
/// ```swift
/// let oam = OamClient(baseUrl: URL(string: "https://maps.example.org")!)
/// let found = try await oam.search(q: "pharmacie", near: LatLng(12.6392, -8.0028))
/// ```
///
/// Every method throws an `OamApiError` when the API refuses, and a `URLError`
/// when it cannot be reached. Methods and parameters have the names of the
/// TypeScript SDK.
public struct OamClient: Sendable {
  /// Ends with `/v1`.
  public let baseUrl: URL
  public let apiKey: String?
  /// Seconds a request may take.
  public let timeout: TimeInterval
  /// Extra attempts after a 429 or 503 answer.
  public let maxRetries: Int
  package let transport: any OamTransport
  /// Waits before another attempt; replaced by the tests.
  var wait: @Sendable (TimeInterval) async throws -> Void = { try await pause($0) }

  /// - Parameter baseUrl: address of the API, with or without `/v1`.
  public init(
    baseUrl: URL,
    apiKey: String? = nil,
    timeout: TimeInterval = 15,
    maxRetries: Int = 2,
    transport: any OamTransport = URLSessionTransport()
  ) {
    self.baseUrl = Self.normalize(baseUrl)
    let key = apiKey?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    self.apiKey = key.isEmpty ? nil : key
    self.timeout = timeout
    self.maxRetries = max(0, maxRetries)
    self.transport = transport
  }

  // ── Search ────────────────────────────────────────────────────────────────

  /// Finds the position of an address or a locality.
  public func geocode(
    q: String, country: String? = nil, lang: String? = nil, at: LatLng? = nil,
    limit: Int? = nil, worldwide: Bool? = nil
  ) async throws -> OamEnvelope<[GeocodeResult]> {
    try await get(
      "/places/geocode",
      [
        "q": q, "country": country, "lang": lang, "at": at, "limit": limit,
        "worldwide": worldwide,
      ])
  }

  /// One entry per item, in the same order.
  public func geocodeBatch(_ items: [GeocodeQuery]) async throws -> OamEnvelope<[GeocodeBatchItem]>
  {
    try await post("/places/geocode/batch", ["items": items.asJSON()])
  }

  /// Suggestions while the user types; empty under 3 characters.
  public func autocomplete(
    q: String, country: String? = nil, lang: String? = nil, at: LatLng? = nil,
    limit: Int? = nil, worldwide: Bool? = nil
  ) async throws -> OamEnvelope<[GeocodeResult]> {
    try await get(
      "/places/autocomplete",
      [
        "q": q, "country": country, "lang": lang, "at": at, "limit": limit,
        "worldwide": worldwide,
      ])
  }

  /// Describes a position. `detail: .address` adds the street, in `address`.
  public func reverse(
    _ at: LatLng, detail: ReverseDetail? = nil, lang: String? = nil
  ) async throws -> OamEnvelope<ReverseGeocodeResult> {
    try await get(
      "/places/geocode/reverse", ["at": at, "detail": detail?.rawValue, "language": lang])
  }

  public func reverseBatch(
    _ points: [LatLng], detail: ReverseDetail? = nil
  ) async throws -> OamEnvelope<[ReverseGeocodeBatchItem]> {
    let items = points.map { point in
      OamJSON.fields([
        "latitude": .number(point.latitude),
        "longitude": .number(point.longitude),
        "detail": detail.map { .string($0.rawValue) },
      ])
    }
    return try await post("/places/geocode/reverse/batch", ["points": .array(items)])
  }

  /// Checks a written address ("Rue 14, Badalabougou, Bamako") piece by piece
  /// and proposes a clean version. `near` chooses between places of the same
  /// name.
  public func validateAddress(
    address: String, country: String? = nil, near: LatLng? = nil
  ) async throws -> OamEnvelope<AddressValidationResult> {
    try await get(
      "/places/address-validation", ["address": address, "country": country, "near": near])
  }

  /// Plus Code of a position. With `near`, the answer also has the short code
  /// to write next to the name of that town. `length: 11` marks a square of 3 m
  /// instead of 14 m.
  public func encodePlusCode(
    _ at: LatLng, near: LatLng? = nil, length: Int? = nil
  ) async throws -> OamEnvelope<PlusCodeResult> {
    try await get("/places/plus-codes", ["at": at, "near": near, "length": length])
  }

  /// Position of a Plus Code. A short code needs `near`.
  public func decodePlusCode(
    _ code: String, near: LatLng? = nil
  ) async throws -> OamEnvelope<PlusCodeResult> {
    try await get("/places/plus-codes", ["code": code, "near": near])
  }

  /// Places and addresses in one call; `limit` applies to each.
  ///
  /// - Parameters:
  ///   - near: nearest places first, and closer addresses preferred.
  ///   - radiusMeters: keeps the places within this distance; needs `near`.
  ///   - worldwide: also search addresses outside the default country.
  public func search(
    q: String, country: String? = nil, near: LatLng? = nil, radiusMeters: Int? = nil,
    limit: Int? = nil, worldwide: Bool? = nil
  ) async throws -> OamEnvelope<SearchResult> {
    try await get(
      "/places/search",
      [
        "q": q, "country": country, "near": near, "radius": radiusMeters, "limit": limit,
        "worldwide": worldwide,
      ])
  }

  // ── Places ────────────────────────────────────────────────────────────────

  /// One page of places; the next one starts at `meta.nextCursor`.
  ///
  /// - Parameters:
  ///   - area: area id; the areas it contains are included.
  ///   - locality: locality id.
  ///   - category: category slug, see `categories()`.
  ///   - source: origin of the places; `.custom` keeps only those added by the
  ///     operator.
  ///   - radiusMeters: needs `near`.
  public func places(
    country: String? = nil, area: String? = nil, locality: String? = nil, q: String? = nil,
    category: String? = nil, source: PlaceSource? = nil, near: LatLng? = nil,
    radiusMeters: Int? = nil, bbox: BoundingBox? = nil, openNow: Bool? = nil, limit: Int? = nil,
    cursor: String? = nil
  ) async throws -> OamEnvelope<[Place]> {
    try await get(
      "/places",
      [
        "country": country, "area": area, "locality": locality, "q": q, "category": category,
        "source": source?.rawValue, "near": near, "radius": radiusMeters, "bbox": bbox,
        "openNow": openNow, "limit": limit, "cursor": cursor,
      ])
  }

  public func place(_ id: String) async throws -> OamEnvelope<Place> {
    try await get("/places/\(escape(id))")
  }

  public func categories() async throws -> OamEnvelope<[PlaceCategory]> {
    try await get("/places/categories")
  }

  /// Places close to a route, in the order they are met. Pass `Route.geometry`.
  public func placesAlongRoute(
    route: GeoLineString, bufferMeters: Int? = nil, category: String? = nil, q: String? = nil,
    openNow: Bool? = nil, limit: Int? = nil
  ) async throws -> OamEnvelope<[Place]> {
    try await post(
      "/places/along-route",
      [
        "route": route.asJSON(),
        "bufferMeters": bufferMeters.map(OamJSON.int),
        "category": category.map(OamJSON.string),
        "q": q.map(OamJSON.string),
        "openNow": openNow.map(OamJSON.bool),
        "limit": limit.map(OamJSON.int),
      ])
  }

  /// Counts places by category around `center`.
  public func aggregatePlaces(
    center: LatLng, radiusMeters: Int? = nil, categories: [String]? = nil
  ) async throws -> OamEnvelope<PlacesAggregateResult> {
    try await post(
      "/places/aggregate",
      [
        "center": center.json,
        "radiusMeters": radiusMeters.map(OamJSON.int),
        "categories": categories.map { .array($0.map(OamJSON.string)) },
      ])
  }

  /// Counts places by category inside `polygon`.
  public func aggregatePlaces(
    polygon: GeoPolygon, categories: [String]? = nil
  ) async throws -> OamEnvelope<PlacesAggregateResult> {
    try await post(
      "/places/aggregate",
      [
        "polygon": polygon.asJSON(),
        "categories": categories.map { .array($0.map(OamJSON.string)) },
      ])
  }

  // ── Regions ───────────────────────────────────────────────────────────────

  public func countries() async throws -> OamEnvelope<[Country]> {
    try await get("/regions/countries")
  }

  public func country(_ iso2: String) async throws -> OamEnvelope<Country> {
    try await get("/regions/countries/\(escape(iso2))")
  }

  /// Administrative areas of a country, widest first.
  ///
  /// - Parameters:
  ///   - level: 1 (widest) to 4.
  ///   - parent: id of the area that directly contains them.
  public func areas(
    _ iso2: String, level: Int? = nil, parent: String? = nil, q: String? = nil, limit: Int? = nil
  ) async throws -> OamEnvelope<[Area]> {
    try await get(
      "/regions/countries/\(escape(iso2))/areas",
      ["level": level, "parent": parent, "q": q, "limit": limit])
  }

  /// One area, with the areas that contain it.
  public func area(_ idOrSlug: String) async throws -> OamEnvelope<AreaDetail> {
    try await get("/regions/areas/\(escape(idOrSlug))")
  }

  /// Zones that contain each point: administrative areas, polygons or circles.
  /// Nothing is stored; send the zones with the points. Up to 100 points and
  /// 50 zones.
  public func geofence(
    points: [GeofencePoint], zones: [GeofenceZone]
  ) async throws -> OamEnvelope<[GeofenceResult]> {
    try await post("/regions/geofence", ["points": points.asJSON(), "zones": zones.asJSON()])
  }

  /// Time zone and local time of a place, now or at `time`.
  public func timeZone(
    _ at: LatLng, time: Date? = nil, lang: String? = nil
  ) async throws -> OamEnvelope<TimeZoneResult> {
    try await get("/regions/timezone", ["at": at, "time": time, "language": lang])
  }

  /// Cities, villages and neighbourhoods.
  ///
  /// - Parameters:
  ///   - q: exact names come first, then those that begin with it.
  ///   - kind: one kind or several separated by commas, e.g. `QUARTER,SUBURB`.
  ///   - area: area id; the areas it contains are included.
  ///   - geometry: adds `boundary`, and leaves out localities without one.
  ///     Heavy.
  public func localities(
    country: String? = nil, q: String? = nil, kind: String? = nil, area: String? = nil,
    limit: Int? = nil, geometry: Bool? = nil
  ) async throws -> OamEnvelope<[Locality]> {
    try await get(
      "/regions/localities",
      [
        "country": country, "q": q, "kind": kind, "area": area, "limit": limit,
        "geometry": geometry,
      ])
  }

  /// One locality, by the id that `localities()` or `reverse()` gave.
  ///
  /// - Parameters:
  ///   - geometry: adds `boundary`, nil when none is known.
  public func locality(
    _ id: String, geometry: Bool? = nil
  ) async throws -> OamEnvelope<Locality> {
    try await get("/regions/localities/\(escape(id))", ["geometry": geometry])
  }

  // ── Routes ────────────────────────────────────────────────────────────────

  public func directions(
    from: LatLng, to: LatLng, via: [LatLng] = [], mode: TransportMode? = nil,
    alternatives: Bool? = nil, avoid: [AvoidFeature] = [], departureTime: Date? = nil
  ) async throws -> OamEnvelope<DirectionsResult> {
    guard via.isEmpty else {
      return try await post(
        "/routes/directions",
        [
          "waypoints": .array(([from] + via + [to]).map(\.json)),
          "mode": mode.map { .string($0.rawValue) },
          "alternatives": alternatives.map(OamJSON.bool),
          "avoid": avoid.isEmpty ? nil : .array(avoid.map { .string($0.rawValue) }),
          "departure_time": departureTime.map { .string(OamCoding.text($0)) },
        ])
    }
    return try await get(
      "/routes/directions",
      [
        "from": from, "to": to, "mode": mode?.rawValue, "alternatives": alternatives,
        "avoid": list(avoid), "departure_time": departureTime,
      ])
  }

  /// A route with written and spoken instructions, for `NavigationSession`.
  /// `destinationName` is named in the arrival instruction.
  public func navigation(
    from: LatLng, to: LatLng, mode: TransportMode? = nil, lang: String? = nil,
    avoid: [AvoidFeature] = [], departureTime: Date? = nil, destinationName: String? = nil
  ) async throws -> OamEnvelope<DirectionsResult> {
    try await get(
      "/routes/navigation",
      [
        "from": from, "to": to, "mode": mode?.rawValue, "language": lang, "avoid": list(avoid),
        "departure_time": departureTime, "destination_name": destinationName,
      ])
  }

  public func eta(
    from: LatLng, to: LatLng, mode: TransportMode? = nil, departAt: Date? = nil,
    avoid: [AvoidFeature] = []
  ) async throws -> OamEnvelope<EtaResult> {
    try await get(
      "/routes/eta",
      [
        "from": from, "to": to, "mode": mode?.rawValue, "depart_at": departAt,
        "avoid": list(avoid),
      ])
  }

  /// Durations and distances from every origin to every destination.
  public func matrix(
    origins: [LatLng], destinations: [LatLng]? = nil, mode: TransportMode? = nil,
    departureTime: Date? = nil
  ) async throws -> OamEnvelope<MatrixResult> {
    try await get(
      "/routes/matrix",
      [
        "origins": join(origins), "destinations": destinations.map(join),
        "mode": mode?.rawValue, "departure_time": departureTime,
      ])
  }

  /// Puts a recorded GPS track back on the roads.
  public func mapMatching(
    path: [TrackPoint], mode: TransportMode? = nil
  ) async throws -> OamEnvelope<MapMatchResult> {
    let points = path.map { point in
      OamJSON.fields([
        "latitude": .number(point.location.latitude),
        "longitude": .number(point.location.longitude),
        "timestamp": point.time.map { .number($0.timeIntervalSince1970.rounded(.down)) },
        "accuracyMeters": point.accuracyMeters.map(OamJSON.number),
      ])
    }
    return try await post(
      "/routes/map-matching",
      ["mode": mode.map { .string($0.rawValue) }, "path": .array(points)])
  }

  /// Best order to visit `waypoints`.
  ///
  /// - Parameters:
  ///   - before: stops that must come before others, as indices of
  ///     `waypoints`. `[(1, 2)]` passes by waypoint 1, the pickup, before
  ///     waypoint 2, its delivery.
  public func optimize(
    waypoints: [LatLng], mode: TransportMode? = nil, roundtrip: Bool? = nil,
    source: OptimizeSource? = nil, destination: OptimizeDestination? = nil,
    before: [(Int, Int)] = [], departureTime: Date? = nil
  ) async throws -> OamEnvelope<OptimizeResult> {
    try await post(
      "/routes/optimize",
      [
        "waypoints": .array(waypoints.map(\.json)),
        "mode": mode.map { .string($0.rawValue) },
        "departure_time": departureTime.map { .string(OamCoding.text($0)) },
        "roundtrip": roundtrip.map(OamJSON.bool),
        "source": source.map { .string($0.rawValue) },
        "destination": destination.map { .string($0.rawValue) },
        "before": before.isEmpty
          ? nil : .array(before.map { .array([.number(Double($0)), .number(Double($1))]) }),
      ])
  }

  /// Shares stops between several drivers: who serves what, in which order,
  /// within capacities and hours. Up to 20 vehicles and 80 stops.
  ///
  /// - Parameters:
  ///   - departureTime: now when nil.
  ///   - balance: tours of similar length rather than the shortest total.
  ///   - geometry: `false` leaves out the line of each tour, for a faster
  ///     answer.
  public func optimizeFleet(
    vehicles: [FleetVehicle], stops: [FleetStop], mode: TransportMode? = nil,
    departureTime: Date? = nil, balance: Bool? = nil, geometry: Bool? = nil
  ) async throws -> OamEnvelope<FleetResult> {
    try await post(
      "/routes/optimize/fleet",
      [
        "vehicles": vehicles.asJSON(),
        "stops": .array(stops.map(\.json)),
        "mode": mode.map { .string($0.rawValue) },
        "departureTime": departureTime.map { .string(OamCoding.text($0)) },
        "balance": balance.map(OamJSON.bool),
        "geometry": geometry.map(OamJSON.bool),
      ])
  }

  /// Closest points on a road.
  public func nearest(
    _ at: LatLng, mode: TransportMode? = nil, number: Int? = nil
  ) async throws -> OamEnvelope<NearestResult> {
    try await get("/routes/nearest", ["at": at, "mode": mode?.rawValue, "number": number])
  }

  /// Zones reachable within each number of minutes.
  public func isochrone(
    center: LatLng, contours: [Int], mode: TransportMode? = nil, departureTime: Date? = nil
  ) async throws -> OamEnvelope<IsochroneResult> {
    try await get(
      "/routes/isochrone",
      [
        "center": center, "contours": contours.map(String.init).joined(separator: ","),
        "mode": mode?.rawValue, "departure_time": departureTime,
      ])
  }

  // ── Maps and offline ──────────────────────────────────────────────────────

  public func mapStyles() async throws -> OamEnvelope<[MapStyleDescriptor]> {
    try await get("/maps/styles")
  }

  public func mapMetadata() async throws -> OamEnvelope<MapMetadata> {
    try await get("/maps/metadata")
  }

  /// Address of a MapLibre style. Holds the API key: do not share it.
  public func styleUrl(_ styleId: String = "light", lang: String? = nil) -> URL {
    url("/maps/styles/\(escape(styleId))", ["lang": lang, "key": apiKey])
  }

  /// Address of a map picture. Holds the API key: do not share it.
  ///
  /// - Parameters:
  ///   - size: in pixels, e.g. `600x400`.
  ///   - format: ask for `.png` or `.webp` to show it in an app.
  ///   - scale: 1 or 2, for dense screens.
  ///   - markers: positions, e.g. `12.6392,-8.0028`.
  public func staticMapUrl(
    center: LatLng, zoom: Double? = nil, size: String? = nil, theme: OamMapTheme? = nil,
    format: StaticMapFormat? = nil, scale: Int? = nil, quality: Int? = nil,
    markers: [String] = [], path: [LatLng] = []
  ) -> URL {
    url(
      "/maps/static",
      [
        "center": center, "zoom": zoom, "size": size, "theme": theme?.rawValue,
        "format": format?.rawValue, "scale": scale, "quality": quality,
        "markers": markers.joined(separator: "|"), "path": join(path), "key": apiKey,
      ])
  }

  public func pmtilesUrl() -> URL {
    url("/maps/tiles/basemap.pmtiles", ["key": apiKey])
  }

  /// Page listing the licences and the data sources.
  public func legalUrl() -> URL {
    var parts = URLComponents(url: baseUrl, resolvingAgainstBaseURL: true) ?? URLComponents()
    parts.user = nil
    parts.password = nil
    parts.path = "/legal"
    return parts.url ?? baseUrl
  }

  public func offlinePacks() async throws -> OamEnvelope<[OfflinePack]> {
    try await get("/maps/offline/packs")
  }

  public func offlinePackDownloadUrl(_ id: String) -> URL {
    url("/maps/offline/packs/\(escape(id))/download", ["key": apiKey])
  }

  /// SQLite search database of a pack.
  public func offlinePackSearchUrl(_ id: String) -> URL {
    url("/maps/offline/packs/\(escape(id))/search", ["key": apiKey])
  }

  // ── Service ───────────────────────────────────────────────────────────────

  /// What this server can do; needs no key.
  public func capabilities() async throws -> OamEnvelope<Capabilities> {
    try await get("/capabilities")
  }

  /// Whether the API answers; needs no key.
  public func health() async throws -> OamEnvelope<HealthStatus> {
    try await get("/health")
  }

  // ── Requests ──────────────────────────────────────────────────────────────

  private typealias Query = KeyValuePairs<String, (any QueryValue)?>

  private func get<Value>(
    _ path: String, _ query: Query = [:]
  ) async throws -> OamEnvelope<Value> {
    try await send(URLRequest(url: url(path, query)))
  }

  private func post<Value>(
    _ path: String, _ body: KeyValuePairs<String, OamJSON?>
  ) async throws -> OamEnvelope<Value> {
    var request = URLRequest(url: url(path))
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = try OamJSON.fields(body).data()
    return try await send(request)
  }

  private func url(_ path: String, _ query: Query = [:]) -> URL {
    let values = query.compactMap { key, value -> String? in
      guard let text = value?.queryText, !text.isEmpty else { return nil }
      return "\(escape(key))=\(escape(text))"
    }
    let address = baseUrl.absoluteString + path
    let text = values.isEmpty ? address : "\(address)?\(values.joined(separator: "&"))"
    // `baseUrl` is a URL and everything after it is escaped.
    return URL(string: text) ?? baseUrl
  }

  private func send<Value>(_ original: URLRequest) async throws -> OamEnvelope<Value> {
    var request = original
    request.timeoutInterval = timeout
    if let apiKey { request.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization") }

    var attempt = 0
    while true {
      let (data, response) = try await withTimeout(timeout) { [request, transport] in
        try await transport.send(request)
      }
      let status = response.statusCode
      if (200..<300).contains(status) { return try read(data, status) }
      if (status == 429 || status == 503) && attempt < maxRetries {
        try await wait(
          retryDelay(response.value(forHTTPHeaderField: "Retry-After"), attempt: attempt))
        attempt += 1
        continue
      }
      let details =
        (try? JSONDecoder().decode(OamJSON.self, from: data))?["error"] ?? .null
      throw OamApiError(
        code: details["code"].string ?? "HTTP_\(status)",
        message: details["message"].string ?? "Request failed with HTTP \(status)",
        status: status,
        field: details["field"].string,
        requestId: details["requestId"].string,
        docs: details["docs"].string
      )
    }
  }

  private func read<Value>(_ data: Data, _ status: Int) throws -> OamEnvelope<Value> {
    do {
      return try OamCoding.decoder().decode(OamEnvelope<Value>.self, from: data)
    } catch let error as DecodingError {
      throw OamApiError(
        code: "INVALID_RESPONSE",
        message: "The answer is not the one expected from OpenAfricaMaps\(describe(error)).",
        status: status
      )
    }
  }

  private static func normalize(_ raw: URL) -> URL {
    var parts = URLComponents(url: raw, resolvingAgainstBaseURL: true) ?? URLComponents()
    parts.query = nil
    parts.fragment = nil
    var path = parts.percentEncodedPath
    while path.hasSuffix("/") { path.removeLast() }
    parts.percentEncodedPath = path.hasSuffix("/v1") ? path : path + "/v1"
    return parts.url ?? raw
  }
}

/// `Retry-After` in seconds, 10 at most; else 0.2 s, 0.4 s…
private func retryDelay(_ header: String?, attempt: Int) -> TimeInterval {
  let digits = (header ?? "").trimmingCharacters(in: .whitespaces).prefix {
    $0.isASCII && $0.isNumber
  }
  if let seconds = Double(digits), seconds > 0 { return min(seconds, 10) }
  return 0.2 * pow(2, Double(attempt))
}

/// Where a decoding stopped, to help a bug report: " (data.0.name)".
private func describe(_ error: DecodingError) -> String {
  let path: [any CodingKey]
  switch error {
  case .typeMismatch(_, let context), .valueNotFound(_, let context), .dataCorrupted(let context):
    path = context.codingPath
  case .keyNotFound(let key, let context):
    path = context.codingPath + [key]
  @unknown default:
    path = []
  }
  if path.isEmpty { return "" }
  return " (\(path.map { $0.intValue.map(String.init) ?? $0.stringValue }.joined(separator: ".")))"
}

private let unreserved = CharacterSet(
  charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")

/// Escapes everything but letters and digits: a "+" left as it is would be read
/// as a space by the server.
private func escape(_ text: String) -> String {
  text.addingPercentEncoding(withAllowedCharacters: unreserved) ?? ""
}

private func join(_ points: [LatLng]) -> String {
  points.map(\.description).joined(separator: ";")
}

private func list(_ features: [AvoidFeature]) -> String {
  features.map(\.rawValue).joined(separator: ",")
}

/// What can be written in the address of a request.
private protocol QueryValue {
  var queryText: String { get }
}

extension String: QueryValue { fileprivate var queryText: String { self } }
extension Int: QueryValue { fileprivate var queryText: String { String(self) } }
extension Bool: QueryValue { fileprivate var queryText: String { self ? "true" : "false" } }
extension Double: QueryValue { fileprivate var queryText: String { plain(self) } }
extension Date: QueryValue { fileprivate var queryText: String { OamCoding.text(self) } }
extension LatLng: QueryValue { fileprivate var queryText: String { description } }
extension BoundingBox: QueryValue { fileprivate var queryText: String { description } }
