import Foundation

/// What the user picks in an `OamSearchField`.
public struct OamSuggestion: Hashable, Sendable {
  public var id: String?
  public var name: String
  /// Tells apart places of the same name: "Hamdallaye, Bamako".
  public var detail: String?
  public var position: LatLng

  public init(id: String? = nil, name: String, detail: String? = nil, position: LatLng) {
    self.id = id
    self.name = name
    self.detail = detail
    self.position = position
  }

  /// Nil for an area without a known centre, which a map cannot show.
  public init?(_ result: GeocodeResult) {
    guard let position = result.location else { return nil }
    self.init(id: result.id, name: result.name, detail: result.detail, position: position)
  }

  public var label: String {
    guard let detail, !detail.isEmpty else { return name }
    return "\(name), \(detail)"
  }
}

/// Finds suggestions while the user types: the logic of `OamSearchField`, for a
/// field of your own.
public struct OamSuggester: Sendable {
  /// Answers when the API cannot be reached: `OfflineArea.suggest`.
  public typealias Fallback = @Sendable (_ text: String, _ near: LatLng?) throws -> [OamSuggestion]

  public var client: OamClient
  /// Closer results first.
  public var near: LatLng?
  public var country: String?
  public var lang: String?
  /// Also search outside the default country.
  public var worldwide: Bool?
  public var limit = 6
  /// Shorter texts give nothing.
  public var minLength = 3
  /// Seconds to wait before asking, in case the user goes on typing.
  public var debounce: TimeInterval = 0.25
  public var fallback: Fallback?

  public init(client: OamClient) {
    self.client = client
  }

  /// Cancel the task when the text changes: a request that has not left yet
  /// never does.
  public func suggestions(for text: String) async throws -> [OamSuggestion] {
    let query = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard query.count >= minLength else { return [] }
    try await pause(debounce)
    do {
      return try await client.autocomplete(
        q: query, country: country, lang: lang, at: near, limit: limit, worldwide: worldwide
      ).data.compactMap(OamSuggestion.init)
    } catch let error as URLError where error.code != .cancelled {
      guard let fallback else { throw error }
      return try fallback(query, near)
    }
  }
}

/// "80 m", "1.2 km", "34 km".
public func formatDistance(_ meters: Double) -> String {
  if meters < 995 { return "\(Int((meters / 10).rounded()) * 10) m" }
  if meters < 9950 { return "\(kilometers(meters)) km" }
  return "\(Int((meters / 1000).rounded())) km"
}

extension Place {
  /// "Pharmacy · Rue 14 · Open": what is known of this place, on one line.
  public func summary(open: String = "Open", closed: String = "Closed") -> String {
    [category?.name, address ?? geo?.locality?.name, isOpenNow.map { $0 ? open : closed }]
      .compactMap { $0 }
      .joined(separator: " · ")
  }
}
