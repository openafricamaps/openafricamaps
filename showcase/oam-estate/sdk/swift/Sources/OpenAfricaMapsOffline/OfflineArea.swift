import Foundation
import OpenAfricaMaps

public struct OfflineError: Error, LocalizedError, Hashable, Sendable {
  public enum Code: String, Sendable {
    /// This pack is already being downloaded.
    case busy
    /// The server refused a file.
    case refused
    /// A file is not the one announced: read the list of packs again.
    case damaged
    /// This theme was not downloaded, or this pack has no search database.
    case missing
    /// The pack needs a newer version of this SDK.
    case tooRecent
    /// SQLite could not read the search database.
    case database
  }

  public let code: Code
  public let message: String

  init(_ code: Code, _ message: String) {
    self.code = code
    self.message = message
  }

  public var errorDescription: String? { message }
}

/// A locality, a street or a place of an offline pack.
public struct OfflineResult: Hashable, Sendable {
  public struct Kind: OamWord {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }

    public static let locality: Self = "locality"
    public static let street: Self = "street"
    public static let place: Self = "place"
  }

  /// Same id as in the API.
  public let id: String
  public let kind: Kind
  public let name: String
  /// Kind of locality, class of street or category of place.
  public let category: String?
  /// Neighbourhood or administrative area.
  public let area: String?
  public let countryCode: String?
  public let address: String?
  public let phone: String?
  /// Raw OpenStreetMap `opening_hours` value.
  public let openingHours: String?
  public let position: LatLng
  /// Nil without a position to measure from.
  public let distanceMeters: Double?
}

/// An area on the device: its map, and the search of its localities, streets and
/// places. Routes are not included.
public final class OfflineArea: Sendable {
  public let pack: OfflinePack
  private let folder: URL
  private let fonts: URL
  private let database = Locked<SearchDatabase?>(nil)

  init(pack: OfflinePack, folder: URL, fonts: URL) {
    self.pack = pack
    self.folder = folder
    self.fonts = fonts
  }

  /// Whether `remote`, from `offlinePacks()`, is newer than this one.
  public func isOlder(than remote: OfflinePack) -> Bool { remote.createdAt > pack.createdAt }

  public func contains(_ point: LatLng) -> Bool { pack.bbox.contains(point) }

  /// A MapLibre style that reads nothing from the network, for `OamMap.style`.
  /// The theme must be one of those downloaded.
  public func style(_ theme: OamMapTheme = .light) throws -> String {
    let file = folder.appendingPathComponent("style-\(theme.rawValue).json")
    guard let data = try? Data(contentsOf: file) else {
      throw OfflineError(.missing, "The theme \"\(theme.rawValue)\" was not downloaded.")
    }
    let json = try JSONDecoder().decode(OamJSON.self, from: data)
    var style = json.object ?? [:]

    // Built here rather than at download: the folder of an app moves when iOS
    // updates it.
    style["glyphs"] = .string("\(address(of: fonts))/{fontstack}/{range}.pbf")
    if !json["sprite"].isNull {
      let sprite = folder.appendingPathComponent("sprite-\(theme.rawValue)")
      style["sprite"] = .string(address(of: sprite))
    }
    // The pack holds the basemap; the administrative boundaries stay online.
    var basemap = json["sources"]["basemap"].object ?? [:]
    basemap["tiles"] = nil
    basemap["url"] = .string(
      "pmtiles://\(address(of: folder.appendingPathComponent("map.pmtiles")))")
    basemap["maxzoom"] = .number(pack.maxzoom)
    style["sources"] = ["basemap": .object(basemap)]
    style["layers"] = .array(
      (json["layers"].array ?? []).filter { layer in
        let source = layer["source"]
        return source.isNull || source == "basemap"
      })
    return String(decoding: try OamJSON.object(style).data(), as: UTF8.self)
  }

  /// Localities, streets and places by name. Accents do not matter and the last
  /// word may be unfinished. `near` puts the closest first among equals and
  /// fills `distanceMeters`.
  public func search(
    _ text: String, near: LatLng? = nil, limit: Int = 20
  ) throws -> [OfflineResult] {
    let words = text.split(whereSeparator: \.isWhitespace)
      .filter { word in word.contains { $0.isLetter || $0.isNumber } }
      .map { "\"\($0.replacingOccurrences(of: "\"", with: "\"\""))\"" }
    guard !words.isEmpty else { return [] }
    let from = near ?? pack.bbox.center
    return try read { database in
      try database.results(
        """
        WITH hits AS MATERIALIZED (
          SELECT e.*, f.rank * e.importance AS score,
                 (e.lat - ?1) * (e.lat - ?1)
               + (e.lng - ?2) * ?3 * (e.lng - ?2) * ?3 AS d2
            FROM entries_fts AS f
            JOIN entries AS e ON e.id = f.rowid
           WHERE entries_fts MATCH ?4
           ORDER BY score
           LIMIT 200
        )
        SELECT *, min(d2)
          FROM hits
         GROUP BY CASE kind WHEN 'street' THEN name ELSE id END
         ORDER BY score, d2
         LIMIT ?5
        """,
        [
          .number(from.latitude), .number(from.longitude),
          .number(cos(from.latitude * .pi / 180)),
          .text(words.joined(separator: " ") + "*"), .count(limit),
        ],
        from: near)
    }
  }

  /// Places around `point`, closest first. `category` is a slug of
  /// `OamClient.categories()`, e.g. `pharmacie`.
  public func nearby(
    _ point: LatLng, category: String? = nil, radiusMeters: Double = 2000, limit: Int = 20
  ) throws -> [OfflineResult] {
    let cosine = cos(point.latitude * .pi / 180)
    let height = radiusMeters / 111_195
    return try read { database in
      try database.results(
        """
        SELECT e.*, (e.lat - ?1) * (e.lat - ?1)
                  + (e.lng - ?2) * ?3 * (e.lng - ?2) * ?3 AS d2
          FROM entries_rtree AS r
          JOIN entries AS e ON e.id = r.id
         WHERE r.max_lng >= ?2 - ?5 AND r.min_lng <= ?2 + ?5
           AND r.max_lat >= ?1 - ?4 AND r.min_lat <= ?1 + ?4
           AND e.kind = 'place' AND (?6 IS NULL OR e.category = ?6)
           AND d2 <= ?4 * ?4
         ORDER BY d2
         LIMIT ?7
        """,
        [
          .number(point.latitude), .number(point.longitude), .number(cosine), .number(height),
          .number(height / cosine), .text(category), .count(limit),
        ],
        from: point)
    }
  }

  /// For `OamSearchField` and `OamSuggester.fallback`.
  @Sendable
  public func suggest(_ text: String, near: LatLng?) throws -> [OamSuggestion] {
    try search(text, near: near, limit: 8).map {
      OamSuggestion(id: $0.id, name: $0.name, detail: $0.area, position: $0.position)
    }
  }

  /// Frees the search database; the next search opens it again.
  public func close() {
    database.withLock { $0 = nil }
  }

  private func read<Result>(_ body: (SearchDatabase) throws -> Result) throws -> Result {
    try database.withLock { known in
      if let known { return try body(known) }
      let file = folder.appendingPathComponent("search.sqlite")
      guard FileManager.default.fileExists(atPath: file.path) else {
        throw OfflineError(.missing, "The pack \"\(pack.id)\" has no search database.")
      }
      let database = try SearchDatabase(path: file.path)
      guard try database.version() == 1 else {
        throw OfflineError(.tooRecent, "This pack needs a newer version of the SDK.")
      }
      known = database
      return try body(database)
    }
  }
}

/// `file:///…` without a final slash, spaces escaped.
private func address(of file: URL) -> String {
  let text = file.absoluteString
  return text.hasSuffix("/") ? String(text.dropLast()) : text
}
