import Foundation
import Testing

@testable import OpenAfricaMaps

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

private let a = LatLng(12.6392, -8.0028)
private let b = LatLng(12.65, -7.98)
private let c = LatLng(12.64, -7.99)
private let moment = Date(timeIntervalSince1970: 1_767_323_045)
private let zone = GeoPolygon(outline: [LatLng(12, -8), LatLng(12, -7), LatLng(13, -7)])

/// Every method of the TypeScript SDK, with the request that it sends for the
/// same call: the expected lines were printed by `sdks/sdk`.
struct EndpointTests {
  struct Request: Sendable, CustomTestStringConvertible {
    let name: String
    let line: String
    let call: @Sendable (OamClient) async throws -> Void
    var testDescription: String { name }

    init(
      _ name: String, _ line: String, _ call: @escaping @Sendable (OamClient) async throws -> Void
    ) {
      self.name = name
      self.line = line
      self.call = call
    }
  }

  struct Address: Sendable, CustomTestStringConvertible {
    let name: String
    let line: String
    let call: @Sendable (OamClient) -> URL
    var testDescription: String { name }

    init(_ name: String, _ line: String, _ call: @escaping @Sendable (OamClient) -> URL) {
      self.name = name
      self.line = line
      self.call = call
    }
  }

  @Test(arguments: requests)
  func sendsTheRequestOfTheTypeScriptSDK(_ request: Request) async throws {
    let server = FakeServer([.json(#"{"data":[]}"#)])
    // An empty list is not what most methods read: only the request counts here.
    do {
      try await request.call(server.client(apiKey: "k&y"))
    } catch let error as OamApiError {
      #expect(error.code == "INVALID_RESPONSE")
    }
    let sent = try #require(server.requests.first)
    #expect(try describe(sent) == request.line)
    #expect(sent.value(forHTTPHeaderField: "Authorization") == "Bearer k&y")
    #expect(sent.url?.absoluteString.contains("k%26y") == false)
  }

  @Test(arguments: addresses)
  func writesTheAddressOfTheTypeScriptSDK(_ address: Address) throws {
    let url = address.call(FakeServer([]).client(apiKey: "k&y"))
    #expect(try describe(url) == address.line)
  }

  @Test func noMethodOfTheTypeScriptSDKIsMissing() throws {
    let source = try String(
      contentsOf: packages.appendingPathComponent("sdk/src/client.ts"), encoding: .utf8)
    let start = try #require(source.range(of: "export class OamClient {"))
    let end = try #require(source.range(of: "\n}", range: start.upperBound..<source.endIndex))
    // Methods are indented by two spaces; private ones start with "private".
    let methods = source[start.upperBound..<end.lowerBound].split(separator: "\n").compactMap {
      line -> String? in
      guard line.hasPrefix("  "), let bracket = line.firstIndex(of: "(") else { return nil }
      var name = line[..<bracket].dropFirst(2)
      if name.hasPrefix("async ") { name = name.dropFirst(6) }
      let isName = name.first?.isLetter == true && name.allSatisfy { $0.isLetter || $0.isNumber }
      return isName && name != "constructor" ? String(name) : nil
    }
    #expect(methods.count >= 40)
    let known = Set(Self.requests.map(\.name) + Self.addresses.map(\.name))
    #expect(Set(methods).subtracting(known).sorted() == [], "missing in the Swift SDK")
  }

  /// `GET /places/geocode at=… & q=…`, parameters in alphabetical order.
  private func describe(_ request: URLRequest) throws -> String {
    var line = "\(request.httpMethod ?? "GET") \(try describe(#require(request.url)))"
    if let body = request.httpBody {
      line +=
        " "
        + String(decoding: try JSONDecoder().decode(OamJSON.self, from: body).data(), as: UTF8.self)
    }
    return line
  }

  private func describe(_ url: URL) throws -> String {
    let parts = try #require(URLComponents(url: url, resolvingAgainstBaseURL: true))
    #expect(parts.host == "maps.test")
    let path = parts.percentEncodedPath.replacingOccurrences(of: "/v1", with: "")
    let query = (parts.queryItems ?? []).map { "\($0.name)=\($0.value ?? "")" }.sorted()
    return query.isEmpty ? path : "\(path) \(query.joined(separator: " & "))"
  }

  static let requests: [Request] = [
    Request(
      "geocode",
      #"GET /places/geocode at=12.6392,-8.0028 & country=ml & lang=fr & limit=3 & q=Ségou + "Mopti" & co & worldwide=true"#
    ) {
      _ = try await $0.geocode(
        q: "Ségou + \"Mopti\" & co", country: "ml", lang: "fr", at: a, limit: 3, worldwide: true)
    },
    Request(
      "geocodeBatch",
      #"POST /places/geocode/batch {"items":[{"at":{"latitude":12.6392,"longitude":-8.0028},"country":"ml","q":"Bamako"},{"limit":1,"q":"Dakar"}]}"#
    ) {
      _ = try await $0.geocodeBatch([
        GeocodeQuery(q: "Bamako", country: "ml", at: a), GeocodeQuery(q: "Dakar", limit: 1),
      ])
    },
    Request(
      "autocomplete",
      #"GET /places/autocomplete at=12.6392,-8.0028 & country=ml & lang=fr & limit=3 & q=bada & worldwide=false"#
    ) {
      _ = try await $0.autocomplete(
        q: "bada", country: "ml", lang: "fr", at: a, limit: 3, worldwide: false)
    },
    Request(
      "reverse",
      #"GET /places/geocode/reverse at=12.6392,-8.0028 & detail=address & language=fr"#
    ) {
      _ = try await $0.reverse(a, detail: .address, lang: "fr")
    },
    Request(
      "reverseBatch",
      #"POST /places/geocode/reverse/batch {"points":[{"detail":"address","latitude":12.6392,"longitude":-8.0028},{"detail":"address","latitude":12.65,"longitude":-7.98}]}"#
    ) {
      _ = try await $0.reverseBatch([a, b], detail: .address)
    },
    Request(
      "validateAddress",
      #"GET /places/address-validation address=Rue 14, Bamako & country=ml & near=12.6392,-8.0028"#
    ) {
      _ = try await $0.validateAddress(address: "Rue 14, Bamako", country: "ml", near: a)
    },
    Request(
      "encodePlusCode",
      #"GET /places/plus-codes at=12.6392,-8.0028 & length=11 & near=12.65,-7.98"#
    ) {
      _ = try await $0.encodePlusCode(a, near: b, length: 11)
    },
    Request(
      "decodePlusCode",
      #"GET /places/plus-codes code=JXQW+M4 & near=12.6392,-8.0028"#
    ) {
      _ = try await $0.decodePlusCode("JXQW+M4", near: a)
    },
    Request(
      "search",
      #"GET /places/search country=ml & limit=5 & near=12.6392,-8.0028 & q=pharmacie & radius=500 & worldwide=true"#
    ) {
      _ = try await $0.search(
        q: "pharmacie", country: "ml", near: a, radiusMeters: 500, limit: 5, worldwide: true)
    },
    Request(
      "places",
      #"GET /places area=a1 & bbox=-8.1,12.5,-7.9,12.7 & category=pharmacie & country=ml & cursor=c=1 & limit=9 & locality=l1 & near=12.6392,-8.0028 & openNow=true & q=x & radius=500 & source=custom"#
    ) {
      _ = try await $0.places(
        country: "ml", area: "a1", locality: "l1", q: "x", category: "pharmacie", source: .custom,
        near: a, radiusMeters: 500,
        bbox: BoundingBox(west: -8.1, south: 12.5, east: -7.9, north: 12.7), openNow: true,
        limit: 9, cursor: "c=1")
    },
    Request(
      "place",
      #"GET /places/osm%2Fn%201"#
    ) {
      _ = try await $0.place("osm/n 1")
    },
    Request(
      "categories",
      #"GET /places/categories"#
    ) {
      _ = try await $0.categories()
    },
    Request(
      "placesAlongRoute",
      #"POST /places/along-route {"bufferMeters":200,"category":"pharmacie","limit":5,"openNow":false,"q":"x","route":{"coordinates":[[-8.0028,12.6392],[-7.98,12.65]],"type":"LineString"}}"#
    ) {
      _ = try await $0.placesAlongRoute(
        route: GeoLineString(points: [a, b]), bufferMeters: 200, category: "pharmacie", q: "x",
        openNow: false, limit: 5)
    },
    Request(
      "aggregatePlaces",
      #"POST /places/aggregate {"categories":["pharmacie"],"center":{"latitude":12.6392,"longitude":-8.0028},"radiusMeters":1000}"#
    ) {
      _ = try await $0.aggregatePlaces(center: a, radiusMeters: 1000, categories: ["pharmacie"])
    },
    Request(
      "aggregatePlaces",
      #"POST /places/aggregate {"polygon":{"coordinates":[[[-8,12],[-7,12],[-7,13],[-8,12]]],"type":"Polygon"}}"#
    ) {
      _ = try await $0.aggregatePlaces(polygon: zone)
    },
    Request(
      "countries",
      #"GET /regions/countries"#
    ) {
      _ = try await $0.countries()
    },
    Request(
      "country",
      #"GET /regions/countries/ml"#
    ) {
      _ = try await $0.country("ml")
    },
    Request(
      "areas",
      #"GET /regions/countries/ml/areas level=2 & limit=4 & parent=p1 & q=Ségou"#
    ) {
      _ = try await $0.areas("ml", level: 2, parent: "p1", q: "Ségou", limit: 4)
    },
    Request(
      "area",
      #"GET /regions/areas/segou"#
    ) {
      _ = try await $0.area("segou")
    },
    Request(
      "geofence",
      #"POST /regions/geofence {"points":[{"id":"moto","latitude":12.6392,"longitude":-8.0028},{"latitude":12.65,"longitude":-7.98}],"zones":[{"area":"a1","id":"z1"},{"id":"z2","polygon":{"coordinates":[[[-8,12],[-7,12],[-7,13],[-8,12]]],"type":"Polygon"}},{"center":{"latitude":12.64,"longitude":-7.99},"id":"z3","radiusMeters":300}]}"#
    ) {
      _ = try await $0.geofence(
        points: [GeofencePoint(a, id: "moto"), GeofencePoint(b)],
        zones: [
          .area(id: "z1", area: "a1"), .polygon(id: "z2", polygon: zone),
          .circle(id: "z3", center: c, radiusMeters: 300),
        ])
    },
    Request(
      "timeZone",
      #"GET /regions/timezone at=12.6392,-8.0028 & language=fr & time=2026-01-02T03:04:05.000Z"#
    ) {
      _ = try await $0.timeZone(a, time: moment, lang: "fr")
    },
    Request(
      "localities",
      #"GET /regions/localities area=a1 & country=ml & geometry=true & kind=QUARTER,SUBURB & limit=2 & q=x"#
    ) {
      _ = try await $0.localities(
        country: "ml", q: "x", kind: "QUARTER,SUBURB", area: "a1", limit: 2, geometry: true)
    },
    Request("locality", #"GET /regions/localities/l1 geometry=true"#) {
      _ = try await $0.locality("l1", geometry: true)
    },
    Request("locality", #"GET /regions/localities/l1"#) {
      _ = try await $0.locality("l1")
    },
    Request(
      "directions",
      #"GET /routes/directions alternatives=true & avoid=tolls,unpaved & departure_time=2026-01-02T03:04:05.000Z & from=12.6392,-8.0028 & mode=motorcycle & to=12.65,-7.98"#
    ) {
      _ = try await $0.directions(
        from: a, to: b, mode: .motorcycle, alternatives: true, avoid: [.tolls, .unpaved],
        departureTime: moment)
    },
    Request(
      "directions",
      #"POST /routes/directions {"alternatives":false,"avoid":["ferries"],"departure_time":"2026-01-02T03:04:05.000Z","mode":"driving","waypoints":[{"latitude":12.6392,"longitude":-8.0028},{"latitude":12.64,"longitude":-7.99},{"latitude":12.65,"longitude":-7.98}]}"#
    ) {
      _ = try await $0.directions(
        from: a, to: b, via: [c], mode: .driving, alternatives: false, avoid: [.ferries],
        departureTime: moment)
    },
    Request(
      "navigation",
      #"GET /routes/navigation avoid=tolls & departure_time=2026-01-02T03:04:05.000Z & destination_name=Marché & from=12.6392,-8.0028 & language=fr & mode=walking & to=12.65,-7.98"#
    ) {
      _ = try await $0.navigation(
        from: a, to: b, mode: .walking, lang: "fr", avoid: [.tolls], departureTime: moment,
        destinationName: "Marché")
    },
    Request(
      "eta",
      #"GET /routes/eta avoid=tolls & depart_at=2026-01-02T03:04:05.000Z & from=12.6392,-8.0028 & mode=driving & to=12.65,-7.98"#
    ) {
      _ = try await $0.eta(from: a, to: b, mode: .driving, departAt: moment, avoid: [.tolls])
    },
    Request(
      "matrix",
      #"GET /routes/matrix destinations=12.64,-7.99 & mode=driving & origins=12.6392,-8.0028;12.65,-7.98"#
    ) {
      _ = try await $0.matrix(origins: [a, b], destinations: [c], mode: .driving)
    },
    Request(
      "mapMatching",
      #"POST /routes/map-matching {"mode":"driving","path":[{"accuracyMeters":10,"latitude":12.6392,"longitude":-8.0028,"timestamp":1767323045},{"latitude":12.65,"longitude":-7.98}]}"#
    ) {
      _ = try await $0.mapMatching(
        path: [TrackPoint(a, time: moment, accuracyMeters: 10), TrackPoint(b)], mode: .driving)
    },
    Request(
      "optimize",
      #"POST /routes/optimize {"destination":"last","mode":"driving","roundtrip":false,"source":"first","waypoints":[{"latitude":12.6392,"longitude":-8.0028},{"latitude":12.65,"longitude":-7.98},{"latitude":12.64,"longitude":-7.99}]}"#
    ) {
      _ = try await $0.optimize(
        waypoints: [a, b, c], mode: .driving, roundtrip: false, source: .first, destination: .last)
    },
    Request(
      "optimize",
      #"POST /routes/optimize {"before":[[0,1]],"waypoints":[{"latitude":12.6392,"longitude":-8.0028},{"latitude":12.65,"longitude":-7.98}]}"#
    ) {
      _ = try await $0.optimize(waypoints: [a, b], before: [(0, 1)])
    },
    Request(
      "optimizeFleet",
      #"POST /routes/optimize/fleet {"balance":true,"departureTime":"2026-01-02T03:04:05.000Z","geometry":false,"mode":"motorcycle","stops":[{"demand":2,"id":"s1","latitude":12.64,"longitude":-7.99,"notAfter":"2026-01-02T03:04:05.000Z","notBefore":"2026-01-02T03:04:05.000Z","serviceSeconds":60},{"id":"s2","latitude":12.65,"longitude":-7.98}],"vehicles":[{"availableFrom":"2026-01-02T03:04:05.000Z","availableUntil":"2026-01-02T03:04:05.000Z","capacity":10,"end":{"latitude":12.65,"longitude":-7.98},"id":"v1","maxStops":5,"openEnd":false,"start":{"latitude":12.6392,"longitude":-8.0028}},{"id":"v2","start":{"latitude":12.65,"longitude":-7.98}}]}"#
    ) {
      _ = try await $0.optimizeFleet(
        vehicles: [
          FleetVehicle(
            id: "v1", start: a, end: b, openEnd: false, capacity: 10, maxStops: 5,
            availableFrom: moment, availableUntil: moment),
          FleetVehicle(id: "v2", start: b),
        ],
        stops: [
          FleetStop(
            id: "s1", at: c, demand: 2, serviceSeconds: 60, notBefore: moment, notAfter: moment),
          FleetStop(id: "s2", at: b),
        ],
        mode: .motorcycle, departureTime: moment, balance: true, geometry: false)
    },
    Request(
      "nearest",
      #"GET /routes/nearest at=12.6392,-8.0028 & mode=walking & number=2"#
    ) {
      _ = try await $0.nearest(a, mode: .walking, number: 2)
    },
    Request(
      "isochrone",
      #"GET /routes/isochrone center=12.6392,-8.0028 & contours=5,10 & departure_time=2026-01-02T03:04:05.000Z & mode=driving"#
    ) {
      _ = try await $0.isochrone(
        center: a, contours: [5, 10], mode: .driving,
        departureTime: moment)
    },
    Request(
      "mapStyles",
      #"GET /maps/styles"#
    ) {
      _ = try await $0.mapStyles()
    },
    Request(
      "mapMetadata",
      #"GET /maps/metadata"#
    ) {
      _ = try await $0.mapMetadata()
    },
    Request(
      "offlinePacks",
      #"GET /maps/offline/packs"#
    ) {
      _ = try await $0.offlinePacks()
    },
    Request(
      "capabilities",
      #"GET /capabilities"#
    ) {
      _ = try await $0.capabilities()
    },
    Request(
      "health",
      #"GET /health"#
    ) {
      _ = try await $0.health()
    },
  ]

  static let addresses: [Address] = [
    Address(
      "styleUrl",
      #"/maps/styles/dark key=k&y & lang=fr"#
    ) {
      $0.styleUrl("dark", lang: "fr")
    },
    Address(
      "staticMapUrl",
      #"/maps/static center=12.6392,-8.0028 & format=png & key=k&y & markers=12.6392,-8.0028|12.65,-7.98 & path=12.6392,-8.0028;12.65,-7.98 & quality=80 & scale=2 & size=600x400 & theme=dark & zoom=13.5"#
    ) {
      $0.staticMapUrl(
        center: a, zoom: 13.5, size: "600x400", theme: .dark, format: .png, scale: 2, quality: 80,
        markers: ["12.6392,-8.0028", "12.65,-7.98"], path: [a, b])
    },
    Address(
      "pmtilesUrl",
      #"/maps/tiles/basemap.pmtiles key=k&y"#
    ) {
      $0.pmtilesUrl()
    },
    Address(
      "legalUrl",
      #"/legal"#
    ) {
      $0.legalUrl()
    },
    Address(
      "offlinePackDownloadUrl",
      #"/maps/offline/packs/ba%20ko/download key=k&y"#
    ) {
      $0.offlinePackDownloadUrl("ba ko")
    },
    Address(
      "offlinePackSearchUrl",
      #"/maps/offline/packs/ba%20ko/search key=k&y"#
    ) {
      $0.offlinePackSearchUrl("ba ko")
    },
  ]
}
