import Foundation

/// A point on the map. Colours are written `#RRGGBB`.
public struct OamMarker: Hashable, Identifiable, Sendable {
  /// Unique on the map.
  public var id: String
  public var position: LatLng
  /// Written under the point.
  public var label: String?
  public var color: String
  /// An icon inside the dot, such as `.shop`, or your own picture in its place.
  public var icon: OamIcon?
  /// Of the dot, in points.
  public var radius: Double

  /// `radius` is 8 by default, 14 with an icon.
  public init(
    id: String, position: LatLng, label: String? = nil, color: String = "#C4502A",
    icon: OamIcon? = nil, radius: Double? = nil
  ) {
    self.id = id
    self.position = position
    self.label = label
    self.color = color
    self.icon = icon
    self.radius = radius ?? (icon == nil ? 8 : 14)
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
  /// `imageOf` gives the name of an image in the style, or nil without one.
  package static func markers(
    _ markers: [OamMarker], imageOf: (OamIcon) -> String? = { _ in nil }
  ) -> Data {
    collection(
      markers.filter(\.position.isValid).map { marker in
        let image = marker.icon.flatMap(imageOf)
        let size = marker.icon?.size ?? 0
        let isPicture = image != nil && size > 0
        let dot = size > 0 ? 8 : marker.radius
        return feature(
          marker.id, ["type": "Point", "coordinates": geoJSONPoint(marker.position)],
          [
            "color": .string(marker.color),
            "label": .string(marker.label ?? ""),
            // The engine of iOS wants all of them, even without an icon.
            "icon": .string(isPicture ? "" : image ?? ""),
            "picture": .string(isPicture ? image ?? "" : ""),
            "ink": .string(ink(on: marker.color)),
            "radius": .number(isPicture ? size / 2 : dot),
            "dot": .number(isPicture ? 0 : dot),
            "edge": .number(isPicture ? 0 : 2.5),
            // An icon fills six tenths of the dot.
            "scale": .number(isPicture ? 1 : marker.radius / 20),
          ])
      })
  }

  /// Dark on a light colour, such as yellow, and white on the others.
  private static func ink(on color: String) -> String {
    let rgb = Int(color.drop { $0 == "#" }, radix: 16) ?? 0
    let light =
      0.299 * Double(rgb >> 16 & 0xFF) + 0.587 * Double(rgb >> 8 & 0xFF)
      + 0.114 * Double(rgb & 0xFF)
    return light > 170 ? "#241C19" : "#FFFFFF"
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
