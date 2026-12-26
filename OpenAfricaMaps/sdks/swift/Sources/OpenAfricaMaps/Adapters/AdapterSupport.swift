import Foundation

extension GeocodeResult {
  /// "Rue 14, Hamdallaye, Bamako" without its first name; nil when nothing is
  /// left.
  var detail: String? {
    guard let displayName else { return nil }
    guard displayName.hasPrefix(name) else { return displayName }
    let rest = displayName.dropFirst(name.count).drop { $0 == "," || $0.isWhitespace }
    return rest.isEmpty ? nil : String(rest)
  }
}

/// "pt-BR" → "pt": the API names languages without their region.
func baseLanguage(_ tag: String?) -> String? {
  tag?.split(whereSeparator: { $0 == "-" || $0 == "_" }).first.map { $0.lowercased() }
}

/// A position as Google writes it.
func googlePoint(_ point: LatLng) -> OamJSON {
  ["lat": .number(point.latitude), "lng": .number(point.longitude)]
}

/// A position as GeoJSON and Mapbox write it.
func geoJSONPoint(_ point: LatLng) -> OamJSON {
  .array(point.position.map(OamJSON.number))
}

extension GeoLineString {
  var json: OamJSON {
    [
      "type": "LineString",
      "coordinates": .array(coordinates.map { .array($0.map(OamJSON.number)) }),
    ]
  }
}

extension GeoPolygon {
  var json: OamJSON {
    [
      "type": "Polygon",
      "coordinates": .array(
        coordinates.map { .array($0.map { .array($0.map(OamJSON.number)) }) }),
    ]
  }
}

/// "1.2" for 1234 metres. Rounded first: `%.1f` alone writes 1250 as "1.2".
func kilometers(_ meters: Double) -> String {
  String(format: "%.1f", (meters / 100).rounded() / 10)
}
