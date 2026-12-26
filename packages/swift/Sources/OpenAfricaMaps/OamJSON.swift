import Foundation

/// Any JSON value. Used for `meta`, whose fields change from one endpoint to
/// another, and for the answers of the Google Maps and Mapbox adapters:
///
/// ```swift
/// let answer = try await google.directions(origin: from, destination: to)
/// let line = answer["routes"][0]["overview_polyline"]["points"].string
/// let typed = try answer.decode(MyGoogleDirections.self)
/// ```
public enum OamJSON: Hashable, Sendable {
  case null
  case bool(Bool)
  case number(Double)
  case string(String)
  case array([OamJSON])
  case object([String: OamJSON])

  /// `.null` when the value is not an object or has no such key.
  public subscript(key: String) -> OamJSON {
    if case .object(let fields) = self { return fields[key] ?? .null }
    return .null
  }

  /// `.null` when the value is not an array or is shorter.
  public subscript(index: Int) -> OamJSON {
    if case .array(let items) = self, items.indices.contains(index) { return items[index] }
    return .null
  }

  public var isNull: Bool { self == .null }

  public var bool: Bool? {
    if case .bool(let value) = self { return value }
    return nil
  }

  public var double: Double? {
    if case .number(let value) = self { return value }
    return nil
  }

  /// Nil for a number with decimals.
  public var int: Int? { double.flatMap { Int(exactly: $0) } }

  public var string: String? {
    if case .string(let value) = self { return value }
    return nil
  }

  public var array: [OamJSON]? {
    if case .array(let value) = self { return value }
    return nil
  }

  public var object: [String: OamJSON]? {
    if case .object(let value) = self { return value }
    return nil
  }

  /// The JSON text.
  public func data() throws -> Data {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
    return try encoder.encode(self)
  }

  /// Reads the value as one of your own types.
  public func decode<T: Decodable>(_ type: T.Type = T.self) throws -> T {
    try OamCoding.decoder().decode(type, from: data())
  }

  /// An object without the fields that are nil.
  static func fields(_ values: KeyValuePairs<String, OamJSON?>) -> OamJSON {
    var fields: [String: OamJSON] = [:]
    for (key, value) in values {
      if let value { fields[key] = value }
    }
    return .object(fields)
  }

  static func int(_ value: Int) -> OamJSON { .number(Double(value)) }
}

extension OamJSON: Codable {
  public init(from decoder: any Decoder) throws {
    let value = try decoder.singleValueContainer()
    if value.decodeNil() {
      self = .null
    } else if let bool = try? value.decode(Bool.self) {
      self = .bool(bool)
    } else if let number = try? value.decode(Double.self) {
      self = .number(number)
    } else if let string = try? value.decode(String.self) {
      self = .string(string)
    } else if let array = try? value.decode([OamJSON].self) {
      self = .array(array)
    } else {
      self = .object(try value.decode([String: OamJSON].self))
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.singleValueContainer()
    switch self {
    case .null: try container.encodeNil()
    case .bool(let value): try container.encode(value)
    case .number(let value):
      // Written without ".0", so that an `Int` can be read back.
      if let whole = Int64(exactly: value) {
        try container.encode(whole)
      } else {
        try container.encode(value)
      }
    case .string(let value): try container.encode(value)
    case .array(let value): try container.encode(value)
    case .object(let value): try container.encode(value)
    }
  }
}

extension OamJSON: ExpressibleByStringLiteral, ExpressibleByBooleanLiteral,
  ExpressibleByIntegerLiteral, ExpressibleByFloatLiteral, ExpressibleByArrayLiteral,
  ExpressibleByDictionaryLiteral, ExpressibleByNilLiteral
{
  public init(stringLiteral value: String) { self = .string(value) }
  public init(booleanLiteral value: Bool) { self = .bool(value) }
  public init(integerLiteral value: Int) { self = .int(value) }
  public init(floatLiteral value: Double) { self = .number(value) }
  public init(arrayLiteral elements: OamJSON...) { self = .array(elements) }
  public init(dictionaryLiteral elements: (String, OamJSON)...) {
    self = .object(Dictionary(elements) { _, last in last })
  }
  public init(nilLiteral: ()) { self = .null }
}

/// How the API writes its JSON: dates in ISO 8601, with or without decimals.
package enum OamCoding {
  package static func decoder() -> JSONDecoder {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .custom { decoder in
      let container = try decoder.singleValueContainer()
      let text = try container.decode(String.self)
      guard let date = date(text) else {
        throw DecodingError.dataCorruptedError(
          in: container, debugDescription: "Not an ISO 8601 date: \(text)")
      }
      return date
    }
    return decoder
  }

  package static func encoder() -> JSONEncoder {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
    encoder.dateEncodingStrategy = .custom { date, encoder in
      var container = encoder.singleValueContainer()
      try container.encode(text(date))
    }
    return encoder
  }

  static func date(_ text: String) -> Date? {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let date = formatter.date(from: text) { return date }
    formatter.formatOptions = [.withInternetDateTime]
    return formatter.date(from: text)
  }

  /// In UTC, with milliseconds, as JavaScript writes it.
  static func text(_ date: Date) -> String {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return formatter.string(from: date)
  }
}
