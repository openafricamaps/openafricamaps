import Foundation

/// A word the API may add to: a value this version does not know is kept as it
/// came, in `rawValue`, instead of making the whole answer unreadable.
public protocol OamWord: RawRepresentable, Codable, Hashable, Sendable,
  ExpressibleByStringLiteral, CustomStringConvertible
where RawValue == String {
  init(rawValue: String)
}

extension OamWord {
  public init(stringLiteral value: String) { self.init(rawValue: value) }
  public var description: String { rawValue }
}

public struct TransportMode: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  public static let driving: Self = "driving"
  public static let motorcycle: Self = "motorcycle"
  public static let tricycle: Self = "tricycle"
  public static let truck: Self = "truck"
  public static let walking: Self = "walking"
  public static let cycling: Self = "cycling"
}

public struct AvoidFeature: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  public static let tolls: Self = "tolls"
  public static let ferries: Self = "ferries"
  public static let highways: Self = "highways"
  public static let unpaved: Self = "unpaved"
}

/// Origin of a place; `custom` for those added by the operator.
public struct PlaceSource: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  public static let osm: Self = "osm"
  public static let custom: Self = "custom"
  public static let overture: Self = "overture"
}

public struct StaticMapFormat: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  /// `UIImage` and SwiftUI do not display it by themselves.
  public static let svg: Self = "svg"
  public static let png: Self = "png"
  public static let webp: Self = "webp"
}

/// What a piece of a written address is.
public struct AddressPartType: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  public static let plusCode: Self = "plus_code"
  public static let street: Self = "street"
  public static let landmark: Self = "landmark"
  public static let locality: Self = "locality"
  public static let area: Self = "area"
  public static let country: Self = "country"
  /// Door or flat number, kept as written.
  public static let detail: Self = "detail"
  public static let unknown: Self = "unknown"
}

public struct AddressPartStatus: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  public static let confirmed: Self = "CONFIRMED"
  /// Found under another spelling, in `name`.
  public static let corrected: Self = "CORRECTED"
  /// Several places bear this name.
  public static let ambiguous: Self = "AMBIGUOUS"
  public static let notFound: Self = "NOT_FOUND"
  /// Door numbers are on no map.
  public static let notChecked: Self = "NOT_CHECKED"
}

public struct AddressVerdict: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  public static let confirmed: Self = "CONFIRMED"
  /// Show `suggestedAddress` and ask the person.
  public static let toConfirm: Self = "TO_CONFIRM"
  public static let notFound: Self = "NOT_FOUND"
}

/// Why a stop could not be served.
public struct UnassignedReason: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  /// No road.
  public static let unreachable: Self = "UNREACHABLE"
  /// Heavier than any vehicle can take.
  public static let capacity: Self = "CAPACITY"
  /// Nobody can be there in time.
  public static let time: Self = "TIME"
  /// The vehicles are full.
  public static let noRoom: Self = "NO_ROOM"
}

public struct ManeuverType: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  public static let depart: Self = "depart"
  public static let turn: Self = "turn"
  public static let roundabout: Self = "roundabout"
  public static let fork: Self = "fork"
  public static let merge: Self = "merge"
  public static let ramp: Self = "ramp"
  public static let `continue`: Self = "continue"
  public static let arrive: Self = "arrive"
}

public struct ManeuverModifier: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  public static let left: Self = "left"
  public static let right: Self = "right"
  public static let slightLeft: Self = "slight left"
  public static let slightRight: Self = "slight right"
  public static let sharpLeft: Self = "sharp left"
  public static let sharpRight: Self = "sharp right"
  public static let straight: Self = "straight"
  public static let uturn: Self = "uturn"
}

/// Turn after passing the landmark, just before reaching it, or level with it.
public struct LandmarkPosition: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  public static let after: Self = "after"
  public static let before: Self = "before"
  public static let at: Self = "at"
}

public struct ManeuverImportance: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  public static let critical: Self = "critical"
  public static let important: Self = "important"
  public static let normal: Self = "normal"
  public static let low: Self = "low"
}

/// A function of the server that its operator can switch off.
public struct ApiFeature: OamWord {
  public let rawValue: String
  public init(rawValue: String) { self.rawValue = rawValue }

  public static let places: Self = "places"
  public static let search: Self = "search"
  public static let geocoding: Self = "geocoding"
  public static let batchGeocoding: Self = "batchGeocoding"
  public static let reverseGeocoding: Self = "reverseGeocoding"
  public static let plusCodes: Self = "plusCodes"
  public static let addressValidation: Self = "addressValidation"
  public static let geofencing: Self = "geofencing"
  public static let timeZone: Self = "timeZone"
  public static let routing: Self = "routing"
  public static let navigation: Self = "navigation"
  public static let eta: Self = "eta"
  public static let matrix: Self = "matrix"
  public static let mapMatching: Self = "mapMatching"
  public static let routeOptimization: Self = "routeOptimization"
  public static let nearest: Self = "nearest"
  public static let isochrone: Self = "isochrone"
  public static let adminAreas: Self = "adminAreas"
  public static let vectorTiles: Self = "vectorTiles"
  public static let staticMaps: Self = "staticMaps"
  public static let staticMapsRaster: Self = "staticMapsRaster"
  public static let offlineMaps: Self = "offlineMaps"
  public static let trafficFlow: Self = "trafficFlow"
}
