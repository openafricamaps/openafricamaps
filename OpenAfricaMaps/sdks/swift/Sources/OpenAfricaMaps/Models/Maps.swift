import Foundation

public struct OfflinePack: Codable, Hashable, Identifiable, Sendable {
  public struct Search: Codable, Hashable, Sendable {
    public struct Counts: Codable, Hashable, Sendable {
      public let localities: Int
      public let streets: Int
      public let places: Int
    }

    public let fileName: String?
    public let sizeBytes: Int
    public let sha256: String
    public let schemaVersion: Int?
    public let counts: Counts?
  }

  public let id: String
  public let name: String
  public let countryCode: String?
  public let bbox: BoundingBox
  public let maxzoom: Double
  public let sizeBytes: Int
  public let sha256: String
  public let createdAt: Date
  public let fileName: String?
  public let downloadUrl: String?
  /// SQLite search database; nil for packs built before it existed.
  public let search: Search?
  public let searchUrl: String?
}

public struct MapStyleDescriptor: Codable, Hashable, Identifiable, Sendable {
  public let id: String
  public let name: String
  public let description: String?
  public let url: String
}

/// Tile addresses, for apps that build their own style.
public struct MapMetadata: Codable, Hashable, Sendable {
  public struct Basemap: Codable, Hashable, Sendable {
    /// URL template with `{z}`, `{x}` and `{y}`.
    public let tiles: String
    /// `oam` or `protomaps`.
    public let provider: String
    /// `openmaptiles` or `protomaps-v4`.
    public let schema: String
    public let maxzoom: Double
    /// Nil until the first basemap is built.
    public let version: String?
    public let bbox: BoundingBox?
  }

  public struct Overlay: Codable, Hashable, Sendable {
    public let tiles: String
    public let layers: [String]
  }

  public struct Coverage: Codable, Hashable, Sendable {
    /// ISO codes of the countries served.
    public let countries: [String]
  }

  public let stylesUrl: String
  public let basemap: Basemap
  /// Administrative boundaries.
  public let overlay: Overlay
  public let glyphs: String
  public let sprites: String
  public let coverage: Coverage
}

/// What this server can do.
public struct Capabilities: Codable, Hashable, Sendable {
  public let version: String
  /// False when the operator switched it off; absent when this server does not
  /// know it. See `has(_:)`.
  public let features: [String: Bool]
  /// Travel modes with an engine of their own; nil on older servers.
  public let modes: [TransportMode]?

  /// False only when the operator switched the feature off.
  public func has(_ feature: ApiFeature) -> Bool { features[feature.rawValue] != false }
}

public struct HealthStatus: Codable, Hashable, Sendable {
  public let status: String
  public let timestamp: Date?
}

/// A theme of `styleUrl(_:lang:)`. `white`, `grayscale` and `black` need a
/// Protomaps basemap: see `mapStyles()`.
public enum OamMapTheme: String, CaseIterable, Codable, Sendable {
  case light, dark, white, grayscale, black

  public var isDark: Bool { self == .dark || self == .black }
}
