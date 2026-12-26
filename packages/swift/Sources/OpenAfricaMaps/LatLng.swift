import Foundation

/// A position in degrees, latitude first.
public struct LatLng: Codable, Hashable, Sendable, CustomStringConvertible {
  public var latitude: Double
  public var longitude: Double

  public init(_ latitude: Double, _ longitude: Double) {
    self.latitude = latitude
    self.longitude = longitude
  }

  public init(latitude: Double, longitude: Double) {
    self.init(latitude, longitude)
  }

  /// Reads "12.6392,-8.0028". Nil when the text is not a position.
  public init?(_ text: String) {
    let parts = text.split(separator: ",", omittingEmptySubsequences: false)
      .map { Double($0.trimmingCharacters(in: .whitespaces)) }
    guard parts.count == 2, let latitude = parts[0], let longitude = parts[1] else { return nil }
    self.init(latitude, longitude)
    guard isValid else { return nil }
  }

  public var isValid: Bool {
    latitude.isFinite && longitude.isFinite && abs(latitude) <= 90 && abs(longitude) <= 180
  }

  /// `latitude,longitude`, as the API reads it.
  public var description: String { "\(plain(latitude)),\(plain(longitude))" }

  /// `[longitude, latitude]`, the order of GeoJSON.
  var position: Position { [longitude, latitude] }

  var json: OamJSON {
    ["latitude": .number(latitude), "longitude": .number(longitude)]
  }
}

/// A rectangle in degrees. In JSON: `[west, south, east, north]`.
public struct BoundingBox: Codable, Hashable, Sendable, CustomStringConvertible {
  public var west: Double
  public var south: Double
  public var east: Double
  public var north: Double

  public init(west: Double, south: Double, east: Double, north: Double) {
    self.west = west
    self.south = south
    self.east = east
    self.north = north
  }

  /// The smallest rectangle around `points`; nil without any point.
  public init?(around points: some Sequence<LatLng>) {
    var box: BoundingBox?
    for point in points {
      let known =
        box
        ?? BoundingBox(
          west: point.longitude, south: point.latitude,
          east: point.longitude, north: point.latitude)
      box = BoundingBox(
        west: min(known.west, point.longitude), south: min(known.south, point.latitude),
        east: max(known.east, point.longitude), north: max(known.north, point.latitude))
    }
    guard let box else { return nil }
    self = box
  }

  public init(from decoder: any Decoder) throws {
    let values = try [Double](from: decoder)
    guard values.count == 4 else {
      throw DecodingError.dataCorrupted(
        .init(codingPath: decoder.codingPath, debugDescription: "A bbox has 4 numbers."))
    }
    self.init(west: values[0], south: values[1], east: values[2], north: values[3])
  }

  public func encode(to encoder: any Encoder) throws {
    try [west, south, east, north].encode(to: encoder)
  }

  public var center: LatLng { LatLng((south + north) / 2, (west + east) / 2) }

  public func contains(_ point: LatLng) -> Bool {
    point.longitude >= west && point.longitude <= east
      && point.latitude >= south && point.latitude <= north
  }

  /// `west,south,east,north`, as the API reads it.
  public var description: String { [west, south, east, north].map(plain).joined(separator: ",") }
}

/// A number without ".0" and without an exponent: "12", "0.00001".
func plain(_ value: Double) -> String {
  let text = "\(value)"
  if text.hasSuffix(".0") { return String(text.dropLast(2)) }
  if text.contains("e"), let decimal = Decimal(string: text) { return "\(decimal)" }
  return text
}
