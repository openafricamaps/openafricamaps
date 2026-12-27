import Foundation
import Testing

@testable import OpenAfricaMaps

struct ModelTests {
  @Test func acceptsWhatALaterVersionOfTheAPIAdds() throws {
    let json = """
      {"routes":[{"distanceMeters":1200.5,"durationSeconds":90,"tollPrice":500,
        "geometry":{"type":"LineString","coordinates":[[-8,12.5,310],[-7.9,12.6]]},
        "legs":[{"distanceMeters":1200.5,"durationSeconds":90,"maneuvers":[
          {"type":"hover","modifier":"upwards","distanceMeters":0,"durationSeconds":0,
           "location":{"latitude":12.5,"longitude":-8},"importance":"HUGE"}]}]}],
       "engine":"osrm"}
      """
    let result = try OamCoding.decoder().decode(DirectionsResult.self, from: Data(json.utf8))
    let step = try #require(result.routes.first?.legs.first?.maneuvers.first)
    #expect(step.type.rawValue == "hover")
    #expect(step.modifier?.rawValue == "upwards")
    #expect(step.streetName == nil)
    #expect(result.routes[0].geometry.points == [LatLng(12.5, -8), LatLng(12.6, -7.9)])
  }

  @Test func readsEveryKindOfBoundary() throws {
    func read(_ json: String) throws -> GeoBoundary {
      try JSONDecoder().decode(GeoBoundary.self, from: Data(json.utf8))
    }
    let ring = "[[-8,12],[-7,12],[-7,13],[-8,12]]"
    #expect(try read(#"{"type":"Polygon","coordinates":[\#(ring)]}"#).polygons.count == 1)
    let many = try read(#"{"type":"MultiPolygon","coordinates":[[\#(ring)],[\#(ring)]]}"#)
    #expect(many.polygons.count == 2)
    #expect(many.polygons[1].rings[0][2] == LatLng(13, -7))
    #expect(try read(#"{"type":"Point","coordinates":[1,2]}"#).polygons.isEmpty)
    let again = try JSONDecoder().decode(GeoBoundary.self, from: JSONEncoder().encode(many))
    #expect(again == many)
  }

  @Test func readsDatesWithOrWithoutMilliseconds() {
    let date = Date(timeIntervalSince1970: 1_767_323_045)
    #expect(OamCoding.date("2026-01-02T03:04:05.000Z") == date)
    #expect(OamCoding.date("2026-01-02T03:04:05Z") == date)
    #expect(OamCoding.date("2026-01-02T04:04:05+01:00") == date)
    #expect(OamCoding.date("yesterday") == nil)
    #expect(OamCoding.text(date) == "2026-01-02T03:04:05.000Z")
  }

  @Test func readsPositionsWrittenLatitudeFirst() {
    #expect(LatLng("12.6392, -8.0028") == LatLng(12.6392, -8.0028))
    #expect(LatLng("12.6392") == nil)
    #expect(LatLng("112,8") == nil)
    #expect(LatLng("a,b") == nil)
    #expect(LatLng(0.0000005, 12).description == "0.0000005,12")
  }

  @Test func boxesKeepLongitudeFirst() throws {
    let box = try JSONDecoder().decode(BoundingBox.self, from: Data("[-8.1,12.5,-7.9,12.7]".utf8))
    #expect(box.west == -8.1)
    #expect(box.north == 12.7)
    #expect(box.contains(LatLng(12.6, -8)))
    #expect(!box.contains(LatLng(-8, 12.6)))
    #expect(BoundingBox(around: [LatLng(1, 5), LatLng(-1, 7)])?.description == "5,-1,7,1")
    #expect(BoundingBox(around: []) == nil)
    #expect(throws: DecodingError.self) {
      try JSONDecoder().decode(BoundingBox.self, from: Data("[1,2]".utf8))
    }
  }

  @Test func knowsWhatTheServerCanDo() throws {
    let json =
      #"{"version":"1.0.0","features":{"routing":true,"isochrone":false},"modes":["driving"]}"#
    let can = try JSONDecoder().decode(Capabilities.self, from: Data(json.utf8))
    #expect(can.has("routing"))
    #expect(!can.has("isochrone"))
    #expect(can.has("something-else"), "only a clear no is a no")
    #expect(can.modes == [.driving])
  }

  @Test func writesWholeNumbersWithoutADecimalPoint() throws {
    let json: OamJSON = ["a": 1, "b": 1.5, "c": nil, "d": [true, "x/y"]]
    #expect(
      String(decoding: try json.data(), as: UTF8.self)
        == #"{"a":1,"b":1.5,"c":null,"d":[true,"x/y"]}"#)
    #expect(json["d"][1].string == "x/y")
    #expect(json["d"][9].isNull)
    #expect(json["a"].int == 1)
  }
}
