import Foundation

/// Every answer of the API: the data, and what the API says about it.
public struct OamEnvelope<Value: Decodable & Sendable>: Decodable, Sendable {
  public let data: Value
  public let meta: OamMeta
  /// Sources to credit wherever the data is shown.
  public let attribution: [Attribution]
  /// Quote it when reporting a problem to the operator of the API.
  public let requestId: String?

  public init(
    data: Value, meta: OamMeta = OamMeta(), attribution: [Attribution] = [],
    requestId: String? = nil
  ) {
    self.data = data
    self.meta = meta
    self.attribution = attribution
    self.requestId = requestId
  }

  private enum Keys: String, CodingKey {
    case data, meta, attribution, requestId
  }

  public init(from decoder: any Decoder) throws {
    let json = try decoder.container(keyedBy: Keys.self)
    data = try json.decode(Value.self, forKey: .data)
    meta = try json.decodeIfPresent(OamMeta.self, forKey: .meta) ?? OamMeta()
    attribution = try json.decodeIfPresent([Attribution].self, forKey: .attribution) ?? []
    requestId = try json.decodeIfPresent(String.self, forKey: .requestId)
  }
}

/// A data source to credit wherever the data is shown.
public struct Attribution: Codable, Hashable, Sendable {
  public let source: String
  public let license: String?
  public let url: String?
}

/// Set when no engine for the requested mode answered and the result was
/// computed for a car: a truck may be sent on a road it cannot use.
public struct ModeFallback: Codable, Hashable, Sendable {
  public let requested: TransportMode
  public let used: TransportMode
  public let message: String
}

/// What an endpoint says about its answer; each one sets the fields that apply.
public struct OamMeta: Codable, Hashable, Sendable {
  /// Every field, including those without a property here.
  public let json: OamJSON

  public init(json: OamJSON = [:]) {
    self.json = json
  }

  public init(from decoder: any Decoder) throws {
    json = try OamJSON(from: decoder)
  }

  public func encode(to encoder: any Encoder) throws {
    try json.encode(to: encoder)
  }

  /// Lists: number of items in `data`.
  public var count: Int? { json["count"].int }
  /// Lists: limit applied by the server.
  public var limit: Int? { json["limit"].int }
  /// `places()`: pass it as `cursor` to get the next page; nil on the last one.
  public var nextCursor: String? { json["nextCursor"].string }
  /// `search()`: number of places and of addresses.
  public var counts: (places: Int, addresses: Int)? {
    guard let places = json["counts"]["places"].int,
      let addresses = json["counts"]["addresses"].int
    else { return nil }
    return (places, addresses)
  }
  /// `autocomplete()`: shorter queries always return an empty list.
  public var minLength: Int? { json["minLength"].int }
  /// `placesAlongRoute()`: corridor half-width applied.
  public var bufferMeters: Double? { json["bufferMeters"].double }
  /// Batch endpoints.
  public var total: Int? { json["total"].int }
  public var succeeded: Int? { json["succeeded"].int }
  public var failed: Int? { json["failed"].int }
  /// Routes only; nil when the requested mode was served.
  public var modeFallback: ModeFallback? {
    let fallback = json["modeFallback"]
    guard fallback.object != nil else { return nil }
    return ModeFallback(
      requested: TransportMode(rawValue: fallback["requested"].string ?? ""),
      used: TransportMode(rawValue: fallback["used"].string ?? ""),
      message: fallback["message"].string ?? ""
    )
  }
  /// `matrix()`: origins × destinations.
  public var cells: Int? { json["cells"].int }
  /// `mapMatching()`: a gap between the two means points were discarded.
  public var submitted: Int? { json["submitted"].int }
  public var matched: Int? { json["matched"].int }
  public var confidence: Double? { json["confidence"].double }
  /// `optimize()`.
  public var stops: Int? { json["stops"].int }
  public var roundtrip: Bool? { json["roundtrip"].bool }
  /// `isochrone()`.
  public var center: LatLng? { try? json["center"].decode() }
  public var mode: TransportMode? { json["mode"].string.map(TransportMode.init(rawValue:)) }
  public var contours: [Double]? { json["contours"].array?.compactMap(\.double) }
  public var approximate: Bool? { json["approximate"].bool }
  public var engine: String? { json["engine"].string }
}
