import Foundation

// ── Search ──────────────────────────────────────────────────────────────────

public struct GeocodeAddress: Codable, Hashable, Sendable {
  public let houseNumber: String?
  public let road: String?
  public let neighbourhood: String?
  public let suburb: String?
  public let city: String?
  public let municipality: String?
  public let county: String?
  public let state: String?
  public let country: String?
  public let countryCode: String?
  public let postcode: String?
}

public struct GeocodeResult: Codable, Hashable, Sendable {
  /// `local`: areas and localities; `osm`: streets and places.
  public let source: String
  /// `country`, `admin_area`, `locality` or `plus_code`; the OSM type otherwise.
  public let type: String
  public let id: String?
  /// Short label. For a `plus_code` result, the full code.
  public let name: String
  /// Label with its surroundings, e.g. "Rue 14, Hamdallaye, Bamako".
  public let displayName: String?
  /// ISO 3166-1 alpha-2, in either case.
  public let countryCode: String?
  /// Nil for an area whose centre is unknown.
  public let location: LatLng?
  /// 0 to 1; nil for `osm` results, which have no comparable score.
  public let confidence: Double?
  public let address: GeocodeAddress?
  /// `autocomplete()` only: where the query matches, in `label`.
  public let matchedSubstrings: [MatchedSubstring]?

  /// The longest name there is.
  public var label: String { displayName ?? name }
}

public struct MatchedSubstring: Codable, Hashable, Sendable {
  public let offset: Int
  public let length: Int
}

/// One question of `geocodeBatch()`.
public struct GeocodeQuery: Encodable, Hashable, Sendable {
  public var q: String
  public var country: String?
  public var lang: String?
  public var at: LatLng?
  public var limit: Int?

  public init(
    q: String, country: String? = nil, lang: String? = nil, at: LatLng? = nil, limit: Int? = nil
  ) {
    self.q = q
    self.country = country
    self.lang = lang
    self.at = at
    self.limit = limit
  }
}

/// One entry per item sent, in the same order: `results` when `ok`, else `error`.
public struct GeocodeBatchItem: Codable, Hashable, Sendable {
  public let index: Int
  public let ok: Bool
  public let results: [GeocodeResult]?
  public let error: String?
}

/// One entry per point sent, in the same order: `result` when `ok`, else `error`.
public struct ReverseGeocodeBatchItem: Codable, Hashable, Sendable {
  public let index: Int
  public let ok: Bool
  public let result: ReverseGeocodeResult?
  public let error: String?
}

public struct SearchResult: Codable, Hashable, Sendable {
  public let places: [Place]
  public let addresses: [GeocodeResult]
}

public struct PlusCodePair: Codable, Hashable, Sendable {
  public let global: String
  public let local: String
}

public struct StreetAddress: Codable, Hashable, Sendable {
  public let road: String?
  public let houseNumber: String?
  public let postcode: String?
  public let displayName: String?
}

/// More than the position: adds the street, in `address`.
public enum ReverseDetail: String, Sendable {
  case address
}

public struct ReverseGeocodeResult: Codable, Hashable, Sendable {
  public let country: CountryRef
  /// From the widest area to the deepest one.
  public let breadcrumb: [Area]
  public let locality: LocalityRef?
  /// Best-known place within 500 m.
  public let landmark: Landmark?
  /// Spoken-style address, e.g. "À 40 m au nord de Pharmacie X, Bolibana, Bamako".
  public let humanAddress: String
  public let plusCode: PlusCodePair
  /// `POLYGON`, `VORONOI` or `NEAREST`: how the locality was found.
  public let resolution: String
  /// Only with `detail: .address`; nil when no street is known nearby.
  public let address: StreetAddress?
}

/// A well-known place near a point.
public struct Landmark: Codable, Hashable, Sendable {
  public let id: String
  public let name: String
  public let category: String?
  public let distanceMeters: Double
  /// Where the point is, seen from the landmark (`N`, `NE`…); nil when they
  /// coincide.
  public let direction: String?
}

/// One piece of a written address.
public struct AddressPart: Codable, Hashable, Sendable {
  /// As it was written.
  public let text: String
  public let type: AddressPartType
  public let status: AddressPartStatus
  /// Name on the map.
  public let name: String?
  public let location: LatLng?
}

public struct AddressValidationResult: Codable, Hashable, Sendable {
  public let verdict: AddressVerdict
  /// What `location` is the position of.
  public let precision: AddressPartType?
  public let confirmedParts: Int
  public let checkedParts: Int
  public let suggestedAddress: String?
  public let location: LatLng?
  /// Same answer as `reverse()`; nil outside the installed countries.
  public let place: ReverseGeocodeResult?
  public let parts: [AddressPart]
}

public struct PlusCodeResult: Codable, Hashable, Sendable {
  /// Full code, e.g. "7C4HJXQW+MV".
  public let code: String
  /// Only with `near`: "JXQW+MV", to write next to the name of the town.
  public let shortCode: String?
  /// Centre of the square.
  public let location: LatLng
  public let bbox: BoundingBox
}

// ── Places ──────────────────────────────────────────────────────────────────

/// A category of places. Not named `Category`, which Apple already uses.
public struct PlaceCategory: Codable, Hashable, Sendable {
  public let id: String
  public let name: String
  /// Value of the `category` filter.
  public let slug: String
  public let icon: String?
  /// Set by `categories()` only, as `parentId`.
  public let description: String?
  public let parentId: String?
}

public struct Place: Codable, Hashable, Identifiable, Sendable {
  public struct Contact: Codable, Hashable, Sendable {
    public let phone: String?
    public let website: String?
  }

  public struct Geography: Codable, Hashable, Sendable {
    public let country: CountryRef?
    public let area: AreaRef?
    public let locality: LocalityRef?
  }

  public struct OsmElement: Codable, Hashable, Sendable {
    public let type: String
    public let id: Int
    public let url: String
  }

  /// OSM identity: "n123", "w456" or "r789".
  public let id: String
  public let name: String
  public let location: LatLng
  public let address: String?
  public let category: PlaceCategory?
  public let contact: Contact?
  /// Raw OpenStreetMap `opening_hours` value.
  public let openingHours: String?
  /// Nil when the opening hours are unknown.
  public let isOpenNow: Bool?
  public let geo: Geography?
  /// Nil for a place added by the operator.
  public let osm: OsmElement?
  /// Every OSM tag of the element.
  public let tags: [String: String]?
  /// Only when the search has a position or a route.
  public let distanceMeters: Double?
  /// When this place was last read from OpenStreetMap.
  public let updatedAt: Date?
}

public struct PlacesAggregateResult: Codable, Hashable, Sendable {
  public struct Count: Codable, Hashable, Sendable {
    /// Nil groups the places without a category.
    public let slug: String?
    public let name: String?
    public let count: Int
  }

  public let total: Int
  /// Most frequent first.
  public let categories: [Count]
}
