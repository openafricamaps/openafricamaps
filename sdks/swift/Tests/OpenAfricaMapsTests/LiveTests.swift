import Foundation
import Testing

@testable import OpenAfricaMaps

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

private let address = ProcessInfo.processInfo.environment["OAM_URL"] ?? ""
private let from = LatLng(12.6392, -8.0028)
private let to = LatLng(12.65, -7.98)

/// Calls every method on a running service that holds Mali. It only reads:
///   OAM_URL=http://localhost:3005 swift test --filter Live
@Suite(.enabled(if: !address.isEmpty, "OAM_URL is not set"))
struct LiveTests {
  private let oam = OamClient(baseUrl: URL(string: address) ?? URL(string: "http://localhost")!)

  @Test func service() async throws {
    #expect(try await oam.health().data.status == "ok")
    let can = try await oam.capabilities().data
    #expect(can.has("routing"))
    #expect(can.modes?.contains(.driving) == true)
  }

  @Test func search() async throws {
    let found = try await oam.search(q: "pharmacie", near: from, limit: 5)
    #expect(!found.data.places.isEmpty)
    #expect(found.meta.counts != nil)
    #expect(!found.attribution.isEmpty)
    #expect(try await oam.geocode(q: "Badalabougou", country: "ml").data.first?.location != nil)
    let accent = try await oam.geocode(q: "Ségou", country: "ml").data
    #expect(accent.first?.name.contains("gou") == true)
    let typed = try await oam.autocomplete(q: "badala", country: "ml").data
    #expect(typed.first?.matchedSubstrings?.isEmpty == false)

    let batch = try await oam.geocodeBatch([
      GeocodeQuery(q: "Bamako", country: "ml"), GeocodeQuery(q: "zzzzqqqq", country: "ml"),
    ]).data
    #expect(batch.map(\.index) == [0, 1])
    #expect(batch[0].results?.isEmpty == false)

    let here = try await oam.reverse(from, detail: .address, lang: "fr").data
    #expect(here.country.code.lowercased() == "ml")
    #expect(!here.humanAddress.isEmpty)
    let points = try await oam.reverseBatch([from, LatLng(0, 0)]).data
    #expect(points[0].result?.plusCode.global.isEmpty == false)
    #expect(!points[1].ok)
  }

  @Test func placesAndCategories() async throws {
    let first = try await oam.places(country: "ml", category: "pharmacie", limit: 3)
    #expect(first.data.count == 3)
    let next = try await oam.places(
      country: "ml", category: "pharmacie", limit: 3, cursor: first.meta.nextCursor)
    #expect(next.data[0].id != first.data[0].id)
    #expect(try await oam.place(first.data[0].id).data.name == first.data[0].name)
    #expect(try await !oam.categories().data.isEmpty)
    let box = BoundingBox(west: -8.01, south: 12.63, east: -7.99, north: 12.65)
    #expect(try await oam.places(bbox: box, limit: 5).data.allSatisfy { box.contains($0.location) })

    #expect(try await oam.aggregatePlaces(center: from, radiusMeters: 1000).data.total > 0)
    let zone = GeoPolygon(outline: [
      LatLng(12.63, -8.01), LatLng(12.63, -7.99), LatLng(12.65, -7.99), LatLng(12.65, -8.01),
    ])
    #expect(try await !oam.aggregatePlaces(polygon: zone).data.categories.isEmpty)
  }

  @Test func regions() async throws {
    #expect(try await oam.countries().data.contains { $0.code == "ML" })
    #expect(try await oam.country("ml").data.timezone == "Africa/Bamako")
    let widest = try await oam.areas("ml", level: 1).data
    let inside = try await oam.areas("ml", parent: #require(widest.first?.id)).data
    let area = try await oam.area(#require(inside.first?.id)).data
    #expect(area.breadcrumb.first?.id == widest[0].id)
    let quarters = try await oam.localities(
      country: "ml", q: "badalabougou", limit: 1, geometry: true
    ).data
    #expect((quarters.first?.boundary?.polygons.first?.rings.first?.count ?? 0) > 3)
    #expect(try await oam.timeZone(from, time: Date(), lang: "fr").data.timeZone == "Africa/Bamako")
    let zones = try await oam.geofence(
      points: [GeofencePoint(from), GeofencePoint(to, id: "moto")],
      zones: [.circle(id: "depart", center: from, radiusMeters: 300)]
    ).data
    #expect(zones[0].inside == ["depart"])
    #expect(zones[1].point == "moto")
    #expect(zones[1].nearest?.zone == "depart")
  }

  @Test func routes() async throws {
    let trip = try await oam.directions(from: from, to: to, mode: .motorcycle)
    let route = try #require(trip.data.routes.first)
    #expect(route.geometry.points.count > 10)
    #expect(trip.meta.modeFallback == nil)
    let detour = try await oam.directions(
      from: from, to: to, via: [LatLng(12.645, -7.995)], avoid: [.unpaved],
      departureTime: Date().addingTimeInterval(3600)
    ).data
    #expect(!detour.routes.isEmpty)
    let along = try await oam.placesAlongRoute(route: route.geometry, bufferMeters: 200, limit: 5)
    #expect(!along.data.isEmpty)

    let guided = try await oam.navigation(from: from, to: to, lang: "fr").data
    #expect(guided.routes.first?.legs.first?.maneuvers.first?.instruction?.isEmpty == false)
    #expect(try await oam.eta(from: from, to: to).data.durationSeconds > 60)
    let table = try await oam.matrix(origins: [from, to]).data
    #expect((table.durations[0][1] ?? 0) > 60)
    #expect(try await !oam.nearest(from, number: 2).data.points.isEmpty)

    let start = Date()
    let track = route.geometry.points.prefix(20).enumerated().map { i, position in
      TrackPoint(position, time: start.addingTimeInterval(Double(i) * 10), accuracyMeters: 10)
    }
    #expect(try await !oam.mapMatching(path: track).data.segments.isEmpty)
    let zones = try await oam.isochrone(center: from, contours: [5, 10]).data.features
    #expect(zones.count == 2)
    #expect((zones[0].geometry?.rings.first?.count ?? 0) > 3)
  }

  @Test func deliveries() async throws {
    let tour = try await oam.optimize(waypoints: [from, to, LatLng(12.62, -8.01)]).data
    #expect(Set(tour.waypointOrder) == [0, 1, 2])
    let fleet = try await oam.optimizeFleet(
      vehicles: [
        FleetVehicle(id: "a", start: from, maxStops: 2),
        FleetVehicle(id: "b", start: to, maxStops: 2),
      ],
      stops: [
        FleetStop(id: "1", at: LatLng(12.641, -8.0)),
        FleetStop(id: "2", at: LatLng(12.648, -7.985)),
        FleetStop(id: "3", at: LatLng(12.635, -8.01)),
      ]
    ).data
    #expect(fleet.unassigned.isEmpty)
    #expect(fleet.tours.flatMap(\.stops).count == 3)
    #expect(fleet.tours[0].geometry?.points.isEmpty == false)
  }

  @Test func addressesAndPlusCodes() async throws {
    let checked = try await oam.validateAddress(address: "Rue 14, Badalabougou, Bamako").data
    #expect(checked.verdict != .notFound)
    #expect(checked.parts.count == 3)
    #expect(checked.location != nil)
    let code = try await oam.encodePlusCode(from, near: from).data
    let back = try await oam.decodePlusCode(#require(code.shortCode), near: from).data
    #expect(back.code == code.code)
  }

  @Test func maps() async throws {
    let styles = try await oam.mapStyles().data.map(\.id)
    #expect(styles.contains("light") && styles.contains("dark"))
    #expect(try await !oam.mapMetadata().data.coverage.countries.isEmpty)
    _ = try await oam.offlinePacks()
    let transport = URLSessionTransport()
    let picture = oam.staticMapUrl(
      center: from, zoom: 14, format: .png, markers: [from.description], path: [from, to])
    let (_, answer) = try await transport.send(URLRequest(url: picture))
    #expect(answer.value(forHTTPHeaderField: "Content-Type") == "image/png")
    for url in [oam.styleUrl(), oam.legalUrl()] {
      #expect(try await transport.send(URLRequest(url: url)).1.statusCode == 200, "\(url.path)")
    }
  }

  @Test func aRefusalExplainsItself() async throws {
    let error = try #require(
      await #expect(throws: OamApiError.self) { try await oam.place("n0") })
    #expect(error.status == 404)
    #expect(error.docs != nil)
    #expect(error.requestId != nil)
  }

  @Test func aWholeGuidedDrive() async throws {
    // One point every 5 seconds, 50 m apart: 36 km/h.
    let clock = Locked(Date(timeIntervalSince1970: 1_767_258_000))
    let session = try NavigationSession(
      client: oam, destination: to,
      options: NavigationOptions(mode: .motorcycle, lang: "fr"), now: { clock.withLock { $0 } })
    let events = session.events
    try await session.start(from)
    let drive = try RouteDrive(#require(session.route).geometry.points)
    for meters in stride(from: 0, to: drive.lengthMeters + 50, by: 50) {
      clock.withLock { $0 += 5 }
      session.updatePosition(drive.at(meters: meters).point)
    }
    #expect(session.state.status == .arrived)
    var spoken: [String] = []
    for await event in events {
      if case .announcement(let call) = event, let text = call.text { spoken.append(text) }
      if case .arrival = event { break }
    }
    #expect(spoken.count > 3)
  }

  @Test func adapters() async throws {
    let google = GoogleMapsAdapter(client: oam)
    let trip = try await google.directions(origin: from, destination: to, language: "fr-FR")
    #expect(trip["routes"][0]["overview_polyline"]["points"].string?.isEmpty == false)
    for answer in [
      trip,
      try await google.geocode(address: "Badalabougou", region: "ml"),
      try await google.reverseGeocode(latlng: from),
      try await google.placeAutocomplete(input: "badala", region: "ml"),
      try await google.nearbySearch(location: from, type: "pharmacie"),
      try await google.distanceMatrix(origins: [from], destinations: [to]),
      try await google.timezone(location: from),
    ] {
      #expect(answer["status"] == "OK")
    }
    let mapbox = MapboxAdapter(client: oam)
    for answer in [
      try await mapbox.getDirections(waypoints: [from, to], language: "fr"),
      try await mapbox.getMatrix(coordinates: [from, to]),
      try await mapbox.getOptimization(waypoints: [from, to, LatLng(12.63, -8.01)]),
    ] {
      #expect(answer["code"] == "Ok")
    }
    for answer in [
      try await mapbox.getIsochrone(coordinates: from, contoursMinutes: [5]),
      try await mapbox.forwardGeocode(query: "Badalabougou", country: "ml"),
      try await mapbox.reverseGeocode(from),
    ] {
      #expect(answer["features"].array?.isEmpty == false)
    }
  }
}
