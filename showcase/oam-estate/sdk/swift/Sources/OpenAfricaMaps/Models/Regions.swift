import Foundation

public struct CountryRef: Codable, Hashable, Sendable {
  public let code: String
  public let name: String
}

public struct AreaRef: Codable, Hashable, Sendable {
  public let id: String
  public let name: String
  public let level: Int
  public let localType: String?
}

public struct LocalityRef: Codable, Hashable, Sendable {
  public let id: String
  public let name: String
  public let kind: String
  /// Set by `reverse()` only.
  public let distanceMeters: Double?
}

public struct Country: Codable, Hashable, Sendable {
  public struct MapView: Codable, Hashable, Sendable {
    public let center: LatLng?
    public let defaultZoom: Double?
  }

  public struct LevelLabel: Codable, Hashable, Sendable {
    public let level: Int
    public let singular: String
    public let plural: String
  }

  /// ISO 3166-1 alpha-2, upper case.
  public let code: String
  public let iso3: String?
  public let name: String
  public let status: String
  /// Date of the OpenStreetMap data served for this country.
  public let osmDataTimestamp: Date?
  public let timezone: String?
  public let defaultLocale: String?
  public let map: MapView?
  /// What this country calls each level: "Région", "Cercle"…
  public let levelLabels: [LevelLabel]?
}

public struct Area: Codable, Hashable, Identifiable, Sendable {
  public let id: String
  public let name: String
  public let slug: String
  /// 1 (widest) to 4.
  public let level: Int
  public let localType: String?
  public let countryCode: String?
  public let parentId: String?
}

/// An area, with those that contain it.
public struct AreaDetail: Codable, Hashable, Identifiable, Sendable {
  public let id: String
  public let name: String
  public let slug: String
  /// 1 (widest) to 4.
  public let level: Int
  public let localType: String?
  public let countryCode: String?
  public let parentId: String?
  /// From the widest area to this one, included.
  public let breadcrumb: [Area]
}

public struct Locality: Codable, Hashable, Identifiable, Sendable {
  public let id: String
  public let name: String
  public let slug: String
  /// CITY, TOWN, VILLAGE, HAMLET, SUBURB, QUARTER or NEIGHBOURHOOD.
  public let kind: String
  public let countryCode: String?
  public let areaId: String?
  public let location: LatLng?
  /// Only with `geometry: true`.
  public let boundary: GeoBoundary?
  /// True when the boundary is an estimate, not an official one.
  public let boundaryIsApproximate: Bool?
}

/// A point of `geofence()`.
public struct GeofencePoint: Encodable, Hashable, Sendable {
  public var latitude: Double
  public var longitude: Double
  public var id: String?

  public init(_ position: LatLng, id: String? = nil) {
    latitude = position.latitude
    longitude = position.longitude
    self.id = id
  }
}

/// A zone of `geofence()`.
public struct GeofenceZone: Encodable, Hashable, Sendable {
  public let id: String
  private var area: String?
  private var polygon: GeoPolygon?
  private var center: LatLng?
  private var radiusMeters: Double?

  private init(id: String) {
    self.id = id
  }

  /// An administrative area, by id or slug.
  public static func area(id: String, area: String) -> Self {
    var zone = Self(id: id)
    zone.area = area
    return zone
  }

  public static func polygon(id: String, polygon: GeoPolygon) -> Self {
    var zone = Self(id: id)
    zone.polygon = polygon
    return zone
  }

  /// 5,000 m when `radiusMeters` is nil; 50,000 at most.
  public static func circle(id: String, center: LatLng, radiusMeters: Double? = nil) -> Self {
    var zone = Self(id: id)
    zone.center = center
    zone.radiusMeters = radiusMeters
    return zone
  }
}

public struct GeofenceResult: Codable, Hashable, Sendable {
  public struct Nearest: Codable, Hashable, Sendable {
    public let zone: String
    /// The way to its edge.
    public let distanceMeters: Double
  }

  /// `id` of the point, or its position in the list.
  public let point: String
  /// Ids of the zones that contain it.
  public let inside: [String]
  /// Closest zone when it is in none.
  public let nearest: Nearest?
}

public struct TimeZoneResult: Codable, Hashable, Sendable {
  /// IANA name, e.g. "Africa/Bamako".
  public let timeZone: String
  public let name: String
  public let utcOffsetMinutes: Int
  /// Date and time over there with its offset. A `Date` would lose it.
  public let localTime: String
  public let country: CountryRef?
}
