import Foundation
import Testing

@testable import OpenAfricaMaps

private let a = LatLng(12.6392, -8.0028)
private let b = LatLng(12.65, -7.98)
private let c = LatLng(12.64, -7.99)

/// Both SDKs get the same answers of the API and must give the same result:
/// `Fixtures/record-adapters.mjs` writes what those of `packages/sdk` answer.
struct AdapterTests {
  struct Example: Decodable, Sendable {
    let name: String
    let answer: OamJSON
    let query: String
    let expected: OamJSON
  }

  private typealias Call = @Sendable (GoogleMapsAdapter, MapboxAdapter) async throws -> OamJSON

  private static let calls: [String: Call] = [
    "google.geocode": { google, _ in
      try await google.geocode(address: "Rue 14", region: "ml", language: "fr-FR")
    },
    "google.geocode nothing": { google, _ in try await google.geocode(address: "x") },
    "google.reverseGeocode": { google, _ in
      try await google.reverseGeocode(latlng: a, language: "fr")
    },
    "google.placeAutocomplete": { google, _ in
      try await google.placeAutocomplete(
        input: "rue", location: a, region: "ml", language: "fr-FR")
    },
    "google.nearbySearch": { google, _ in
      try await google.nearbySearch(
        location: a, radius: 500, type: "pharmacie", keyword: "x", openNow: true)
    },
    "google.placeDetails": { google, _ in try await google.placeDetails(placeId: "n1") },
    "google.validateAddress": { google, _ in
      try await google.validateAddress(addressLines: ["Rue 14", "Bamacko"], regionCode: "ML")
    },
    "google.timezone": { google, _ in
      try await google.timezone(
        location: a, timestamp: Date(timeIntervalSince1970: 1_767_323_045), language: "fr")
    },
    "google.directions": { google, _ in
      try await google.directions(
        origin: a, destination: b, mode: .motorcycle, language: "fr-FR")
    },
    "google.distanceMatrix": { google, _ in
      try await google.distanceMatrix(origins: [a, b], destinations: [b, a], mode: .bicycling)
    },
    "mapbox.forwardGeocode": { _, mapbox in
      try await mapbox.forwardGeocode(
        query: "Rue 14", country: "ml", proximity: a, language: "fr", limit: 3)
    },
    "mapbox.reverseGeocode": { _, mapbox in try await mapbox.reverseGeocode(a, language: "fr") },
    "mapbox.getDirections": { _, mapbox in
      try await mapbox.getDirections(
        waypoints: [a, c, b], profile: .drivingTraffic, alternatives: true)
    },
    "mapbox.getDirections spoken": { _, mapbox in
      try await mapbox.getDirections(waypoints: [a, b], profile: .walking, language: "fr-FR")
    },
    "mapbox.getIsochrone": { _, mapbox in
      try await mapbox.getIsochrone(coordinates: a, contoursMinutes: [1, 5])
    },
    "mapbox.getMatrix": { _, mapbox in
      try await mapbox.getMatrix(
        coordinates: [a, b, c], sources: [2], destinations: [0, 1], profile: .cycling)
    },
    "mapbox.getOptimization": { _, mapbox in
      try await mapbox.getOptimization(waypoints: [a, b], roundtrip: false)
    },
  ]

  @Test func answersLikeTheTypeScriptAdapters() async throws {
    let file = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
      .appendingPathComponent("Fixtures/adapters.json")
    let examples = try JSONDecoder().decode([Example].self, from: Data(contentsOf: file))
    #expect(Set(examples.map(\.name)) == Set(Self.calls.keys))

    for example in examples {
      let call = try #require(Self.calls[example.name])
      let server = FakeServer([FakeAnswer(body: try example.answer.data())])
      let client = server.client()
      let result = try await call(GoogleMapsAdapter(client: client), MapboxAdapter(client: client))
      let differences = missing(example.expected, in: result, at: example.name)
      #expect(differences == [])
      let query = URLComponents(url: server.requests[0].url!, resolvingAgainstBaseURL: true)?
        .queryItems?.map { "\($0.name)=\($0.value ?? "")" }.sorted().joined(separator: " & ")
      #expect(query ?? "" == example.query, "\(example.name)")
    }
  }

  /// What `expected` holds and `actual` does not. Two parts follow Google and
  /// Mapbox more closely than the TypeScript SDK, and are checked below: the
  /// compressed line, and the steps of Mapbox.
  private func missing(_ expected: OamJSON, in actual: OamJSON, at path: String) -> [String] {
    switch expected {
    case .object(let fields):
      return fields.flatMap { key, value in
        key == "geojson" || (key == "steps" && path.hasPrefix("mapbox"))
          ? [] : missing(value, in: actual[key], at: "\(path).\(key)")
      }
    case .array(let items):
      guard actual.array?.count == items.count else { return ["\(path): \(actual)"] }
      return items.enumerated().flatMap { missing($1, in: actual[$0], at: "\(path)[\($0)]") }
    default:
      return actual == expected ? [] : ["\(path): \(actual) instead of \(expected)"]
    }
  }

  @Test func writesStepsAsMapboxDoes() async throws {
    let route = """
      {"routes":[{"distanceMeters":10,"durationSeconds":2,
        "geometry":{"type":"LineString","coordinates":[[-8,12],[-8,12.1]]},
        "legs":[{"distanceMeters":10,"durationSeconds":2,"maneuvers":[
          {"type":"turn","modifier":"slight left","streetName":"Rue 14","distanceMeters":10,
           "durationSeconds":2,"location":{"latitude":12,"longitude":-8}}]}]}]}
      """
    let answer = try await MapboxAdapter(client: FakeServer([.data(route)]).client())
      .getDirections(waypoints: [a, b])
    #expect(
      answer["routes"][0]["legs"][0]["steps"][0] == [
        "distance": 10, "duration": 2, "name": "Rue 14",
        "maneuver": ["type": "turn", "modifier": "slight left", "location": [-8, 12]],
      ])
  }

  @Test func writesTheLineOfGoogleWithItsPublishedExample() {
    let line = encodePolyline([
      LatLng(38.5, -120.2), LatLng(40.7, -120.95), LatLng(43.252, -126.453),
    ])
    #expect(line == "_p~iF~ps|U_ulLnnqC_mqNvxq`@")
  }

  @Test func asksForAPictureThatAnAppCanShow() {
    let url = GoogleMapsAdapter(client: FakeServer([]).client()).staticMapUrl(center: a, zoom: 14)
    #expect(url.query?.contains("format=png") == true)
  }
}
