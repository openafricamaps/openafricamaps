import Foundation

/// A point on the map. Colours are written `#RRGGBB`.
public struct OamMarker: Hashable, Identifiable, Sendable {
  /// Unique on the map.
  public var id: String
  public var position: LatLng
  /// Written under the point.
  public var label: String?
  public var color: String
  public var radius: Double

  public init(
    id: String, position: LatLng, label: String? = nil, color: String = "#C4502A",
    radius: Double = 8
  ) {
    self.id = id
    self.position = position
    self.label = label
    self.color = color
    self.radius = radius
  }
}

/// A line on the map, such as `route.geometry.points`.
public struct OamLine: Hashable, Identifiable, Sendable {
  public var id: String
  public var points: [LatLng]
  public var color: String
  public var width: Double

  public init(id: String, points: [LatLng], color: String = "#C4502A", width: Double = 6) {
    self.id = id
    self.points = points
    self.color = color
    self.width = width
  }
}

/// A filled zone, such as the geometry of an `IsochroneFeature`.
public struct OamZone: Hashable, Identifiable, Sendable {
  public var id: String
  public var polygon: GeoPolygon
  public var color: String
  public var opacity: Double

  public init(id: String, polygon: GeoPolygon, color: String = "#C4502A", opacity: Double = 0.2) {
    self.id = id
    self.polygon = polygon
    self.color = color
    self.opacity = opacity
  }
}

/// What `OamMap` draws, as GeoJSON. Kept here, away from the map engine, so that
/// it is tested everywhere.
package enum MapDrawing {
  package static func markers(_ markers: [OamMarker]) -> Data {
    collection(
      markers.filter(\.position.isValid).map { marker in
        feature(
          marker.id, ["type": "Point", "coordinates": geoJSONPoint(marker.position)],
          [
            "color": .string(marker.color),
            "radius": .number(marker.radius),
            "label": .string(marker.label ?? ""),
          ])
      })
  }

  package static func lines(_ lines: [OamLine]) -> Data {
    collection(
      lines.filter { $0.points.count > 1 }.map { line in
        feature(
          line.id, GeoLineString(points: line.points).json,
          ["color": .string(line.color), "width": .number(line.width)])
      })
  }

  package static func zones(_ zones: [OamZone]) -> Data {
    collection(
      zones.filter { !$0.polygon.coordinates.isEmpty }.map { zone in
        feature(
          zone.id, zone.polygon.json,
          ["color": .string(zone.color), "opacity": .number(zone.opacity)])
      })
  }

  package static func position(_ position: LatLng?, color: String) -> Data {
    markers(position.map { [OamMarker(id: "position", position: $0, color: color)] } ?? [])
  }

  private static func feature(
    _ id: String, _ geometry: OamJSON, _ properties: OamJSON
  ) -> OamJSON {
    ["type": "Feature", "id": .string(id), "geometry": geometry, "properties": properties]
  }

  private static func collection(_ features: [OamJSON]) -> Data {
    let json: OamJSON = ["type": "FeatureCollection", "features": .array(features)]
    // Only a number that is not finite can fail, and positions are checked.
    return (try? json.data()) ?? Data(#"{"type":"FeatureCollection","features":[]}"#.utf8)
  }
}
