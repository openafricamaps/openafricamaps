import Foundation
import Testing

@testable import OpenAfricaMaps

private let bamako = LatLng(12.6392, -8.0028)

struct MapTests {
  private func features(_ data: Data) throws -> [OamJSON] {
    try JSONDecoder().decode(OamJSON.self, from: data)["features"].array ?? []
  }

  @Test func drawsMarkersAsGeoJSON() throws {
    let drawn = try features(
      MapDrawing.markers([
        OamMarker(id: "a", position: bamako, label: "Dépôt", color: "#112233"),
        OamMarker(id: "lost", position: LatLng(.nan, 0)),
      ]))
    #expect(drawn.count == 1)
    #expect(drawn[0]["id"] == "a")
    #expect(drawn[0]["geometry"]["coordinates"] == [-8.0028, 12.6392])
    #expect(drawn[0]["properties"]["label"] == "Dépôt")
    #expect(drawn[0]["properties"]["color"] == "#112233")
  }

  @Test func drawsIconsAndPictures() throws {
    let logo = OamIcon.image(named: "logo", size: 60)
    let drawn = try features(
      MapDrawing.markers([
        OamMarker(id: "a", position: bamako, icon: .shop),
        OamMarker(id: "b", position: bamako, color: "#FFEB3B", icon: logo),
        OamMarker(id: "c", position: bamako, icon: .image(named: "lost")),
      ]) { $0 == .shop ? "shop" : $0 == logo ? "logo" : nil }
    ).map { $0["properties"] }
    #expect(drawn.map { $0["icon"] } == ["shop", "", ""])
    #expect(drawn.map { $0["picture"] } == ["", "logo", ""])
    #expect(drawn.map { $0["dot"] } == [14, 0, 8])
    #expect(drawn.map { $0["radius"] } == [14, 30, 8])
    #expect(drawn.map { $0["ink"] } == ["#FFFFFF", "#241C19", "#FFFFFF"])
    #expect(OamIcon.all.count == markerIcons.count)
  }

  @Test func leavesOutLinesOfOnePoint() throws {
    let drawn = try features(
      MapDrawing.lines([
        OamLine(id: "route", points: [bamako, LatLng(12.65, -7.98)]),
        OamLine(id: "too-short", points: [bamako]),
      ]))
    #expect(drawn.map { $0["id"] } == ["route"])
  }

  @Test func drawsZonesAndThePosition() throws {
    let zone = GeoPolygon(outline: [LatLng(12, -8), LatLng(12, -7), LatLng(13, -7)])
    let drawn = try features(MapDrawing.zones([OamZone(id: "z", polygon: zone)]))
    #expect(drawn[0]["geometry"]["coordinates"][0].array?.count == 4)
    #expect(try features(MapDrawing.position(nil, color: "#000000")).isEmpty)
    #expect(try features(MapDrawing.position(bamako, color: "#000000")).count == 1)
  }

  @Test(arguments: [
    (0, "0 m"), (84, "80 m"), (994, "990 m"), (996, "1.0 km"), (1234, "1.2 km"), (1250, "1.3 km"),
    (9940, "9.9 km"), (34_400, "34 km"),
  ])
  func writesDistances(_ meters: Double, _ text: String) {
    #expect(formatDistance(meters) == text)
  }

  @Test func saysWhatIsKnownOfAPlace() throws {
    func place(_ more: String) throws -> Place {
      let json = #"{"id":"n1","name":"A","location":{"latitude":12,"longitude":-8}\#(more)}"#
      return try OamCoding.decoder().decode(Place.self, from: Data(json.utf8))
    }
    #expect(try place("").summary() == "")
    #expect(
      try place(#","address":"Rue 14","isOpenNow":true"#).summary(open: "Ouvert")
        == "Rue 14 · Ouvert")
    let quarter =
      #","geo":{"locality":{"id":"l","name":"Hamdallaye","kind":"QUARTER"}},"isOpenNow":false"#
    #expect(try place(quarter).summary() == "Hamdallaye · Closed")
  }
}

struct SuggesterTests {
  private let street = """
    [{"source":"osm","type":"street","id":"w1","name":"Rue 14","displayName":"Rue 14, Hamdallaye",
      "location":{"latitude":12.6392,"longitude":-8.0028}},
     {"source":"oam","type":"area","name":"Somewhere","location":null}]
    """

  @Test func suggestsWhatAMapCanShow() async throws {
    let server = FakeServer([.data(street)])
    var suggester = OamSuggester(client: server.client())
    suggester.near = bamako
    let found = try await suggester.suggestions(for: " rue 14 ")
    #expect(found.count == 1)
    #expect(found[0].name == "Rue 14")
    #expect(found[0].detail == "Hamdallaye")
    #expect(found[0].label == "Rue 14, Hamdallaye")
    #expect(found[0].position == bamako)
    #expect(server.requests[0].url?.query == "q=rue%2014&at=12.6392%2C-8.0028&limit=6")
  }

  @Test func asksNothingForAShortTextOrWhenTheUserGoesOnTyping() async throws {
    let server = FakeServer([.data(street)])
    let suggester = OamSuggester(client: server.client())
    #expect(try await suggester.suggestions(for: "ru ").isEmpty)
    let first = Task { try await suggester.suggestions(for: "rue") }
    first.cancel()
    await #expect(throws: CancellationError.self) { try await first.value }
    #expect(server.requests.isEmpty)
  }

  @Test func usesTheFallbackOnlyWithoutANetwork() async throws {
    var suggester = OamSuggester(
      client: FakeServer([FakeAnswer(error: URLError(.notConnectedToInternet))]).client())
    suggester.debounce = 0
    let alone = suggester
    await #expect(throws: URLError.self) { try await alone.suggestions(for: "marche") }
    suggester.fallback = { text, _ in [OamSuggestion(name: "Found \(text)", position: bamako)] }
    #expect(try await suggester.suggestions(for: "marche").map(\.name) == ["Found marche"])

    suggester.client = FakeServer([.json("{}", status: 400)]).client()
    let refused = suggester
    await #expect(throws: OamApiError.self) { try await refused.suggestions(for: "marche") }
  }
}
