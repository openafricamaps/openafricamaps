import Foundation

/// `[longitude, latitude]`, the order of GeoJSON. Everything else in this
/// package writes the latitude first, as `LatLng` does.
public typealias Position = [Double]

/// A GeoJSON `LineString`, such as the line of a route.
public struct GeoLineString: Codable, Hashable, Sendable {
  public var type = "LineString"
  public var coordinates: [Position]

  public init(coordinates: [Position]) {
    self.coordinates = coordinates
  }

  public init(points: [LatLng]) {
    self.init(coordinates: points.map(\.position))
  }

  /// The line to draw, latitude first.
  public var points: [LatLng] { coordinates.compactMap(point) }
}

/// A GeoJSON `Polygon`: an outline, then its holes.
public struct GeoPolygon: Codable, Hashable, Sendable {
  public var type = "Polygon"
  public var coordinates: [[Position]]

  public init(coordinates: [[Position]]) {
    self.coordinates = coordinates
  }

  /// The outline is closed when it is not.
  public init(outline: [LatLng]) {
    var ring = outline.map(\.position)
    if let first = ring.first, first != ring.last { ring.append(first) }
    self.init(coordinates: [ring])
  }

  /// The outline, then the holes, latitude first.
  public var rings: [[LatLng]] { coordinates.map { $0.compactMap(point) } }
}

/// The boundary of a locality: a GeoJSON `Polygon` or `MultiPolygon`.
public struct GeoBoundary: Codable, Hashable, Sendable {
  public let polygons: [GeoPolygon]

  private enum Keys: String, CodingKey {
    case type, coordinates
  }

  public init(from decoder: any Decoder) throws {
    let json = try decoder.container(keyedBy: Keys.self)
    switch try json.decode(String.self, forKey: .type) {
    case "Polygon":
      polygons = [GeoPolygon(coordinates: try json.decode([[Position]].self, forKey: .coordinates))]
    case "MultiPolygon":
      polygons = try json.decode([[[Position]]].self, forKey: .coordinates)
        .map(GeoPolygon.init(coordinates:))
    default:
      polygons = []
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var json = encoder.container(keyedBy: Keys.self)
    if polygons.count == 1 {
      try json.encode("Polygon", forKey: .type)
      try json.encode(polygons[0].coordinates, forKey: .coordinates)
    } else {
      try json.encode("MultiPolygon", forKey: .type)
      try json.encode(polygons.map(\.coordinates), forKey: .coordinates)
    }
  }
}

private func point(_ position: Position) -> LatLng? {
  position.count >= 2 ? LatLng(position[1], position[0]) : nil
}

extension Encodable {
  /// This value as JSON, for the body of a request.
  func asJSON() throws -> OamJSON {
    try JSONDecoder().decode(OamJSON.self, from: OamCoding.encoder().encode(self))
  }
}
