import Foundation

// Les réponses du serveur d'OAM-Estate, telles qu'il les écrit.

public struct Point: Codable, Hashable, Sendable {
  public var latitude: Double
  public var longitude: Double
  public init(_ latitude: Double, _ longitude: Double) {
    self.latitude = latitude
    self.longitude = longitude
  }
}

public struct Card: Codable, Hashable, Identifiable, Sendable {
  public var id: String
  public var number: Int
  public var status: String
  public var deal: String
  public var kind: String
  public var title: String
  public var price: Int?
  public var previousPrice: Int?
  public var surface: Int?
  public var rooms: Int?
  public var bedrooms: Int?
  public var furnished: Bool
  public var locality: String?
  public var area: String?
  public var point: Point?
  public var exact: Bool
  public var photo: String?
  public var photoCount: Int
  public var publishedAt: Date?
  public var agency: Bool
  public var favorite: Bool
  public var demo: Bool

  /// Vrai si le prix a baissé depuis la publication.
  public var fell: Bool {
    guard let price, let previousPrice else { return false }
    return previousPrice > price
  }
}

public struct Photo: Codable, Hashable, Identifiable, Sendable {
  public var id: String
  public var url: String
  public var small: String
  public var width: Int
  public var height: Int
}

public struct Owner: Codable, Hashable, Sendable {
  public var id: String
  public var name: String
  public var kind: String
  public var since: Date
  public var listings: Int
}

public struct Market: Codable, Hashable, Sendable {
  public var median: Int
  public var count: Int
  public var perSquareMeter: Bool
}

/// Ce que seul l'annonceur voit de son annonce.
public struct Mine: Codable, Hashable, Sendable {
  public var spot: Point?
  public var showPhone: Bool
  public var reviewNote: String
  public var views: Int
  public var calls: Int
  public var favorites: Int
  public var expiresAt: Date?
  public var missing: [String]
}

public struct Listing: Codable, Hashable, Identifiable, Sendable {
  public var card: Card
  public var description: String
  public var advanceMonths: Int?
  public var depositMonths: Int?
  public var feeMonths: Int?
  public var moveIn: Int?
  public var bathrooms: Int?
  public var floor: Int?
  public var features: [String]
  public var papers: String?
  public var hint: String
  public var landmark: String
  public var plusCode: String
  public var photos: [Photo]
  public var owner: Owner
  public var hasPhone: Bool
  public var market: Market?
  public var mine: Mine?
  public var id: String { card.id }
}

public struct Page: Codable, Sendable {
  public var listings: [Card]
  public var total: Int
  public var next: String?
}

public struct Pin: Codable, Hashable, Identifiable, Sendable {
  public var id: String
  public var point: Point
  public var exact: Bool
  public var price: Int
  public var deal: String
  public var kind: String
}

public struct Pins: Codable, Sendable {
  public var pins: [Pin]
  public var total: Int
}

public struct LocalityHit: Codable, Hashable, Identifiable, Sendable {
  public var id: String
  public var name: String
  public var area: String
  public var count: Int
  public var center: Point
}

/// Un quartier, un temps de trajet ou un contour dessiné. Anneaux en `[longitude, latitude]`.
public struct Zone: Codable, Hashable, Identifiable, Sendable {
  public var id: String
  public var kind: String
  public var label: String
  public var polygons: [[[[Double]]]]
  public var approximate: Bool
  public var center: Point?

  public struct Shape: Hashable, Identifiable, Sendable {
    public var id: String
    public var outline: [Point]
    public var holes: [[Point]]
    public init(id: String, outline: [Point], holes: [[Point]] = []) {
      self.id = id
      self.outline = outline
      self.holes = holes
    }
  }

  public var shapes: [Shape] {
    polygons.enumerated().compactMap { index, rings in
      let points = rings.map { ring in ring.filter { $0.count >= 2 }.map { Point($0[1], $0[0]) } }
      guard let outline = points.first else { return nil }
      return Shape(id: "\(id)-\(index)", outline: outline, holes: Array(points.dropFirst()))
    }
  }
}

public struct Around: Codable, Hashable, Identifiable, Sendable {
  public var category: String
  public var count: Int
  public var nearest: String?
  public var meters: Int?
  public var id: String { category }
}

public struct Trip: Codable, Hashable, Sendable {
  public var minutes: Int
  public var meters: Int
  public var line: [Point]
}

public struct Me: Codable, Hashable, Sendable {
  public var id: String
  public var phone: String
  public var name: String
  public var kind: String
  public var role: String
  public var whatsapp: Bool
  public var demo: Bool
}

public struct CodeSent: Codable, Hashable, Sendable {
  public var phone: String
  public var newcomer: Bool
  public var expiresInSeconds: Int
  /// Le code lui-même, seulement quand le serveur n'envoie aucun SMS.
  public var screenCode: String?
}

public struct SignedIn: Codable, Sendable {
  public var token: String
  public var me: Me
}

public struct PhoneNumber: Codable, Hashable, Sendable {
  public var number: String
  public var whatsapp: Bool
}

public struct Message: Codable, Hashable, Identifiable, Sendable {
  public var id: Int
  public var mine: Bool
  public var text: String
  public var visitAt: Date?
  public var visitAnswer: String?
  public var createdAt: Date
}

public struct Conversation: Codable, Hashable, Identifiable, Sendable {
  public var id: String
  public var listing: Card
  public var with: String
  public var withAgency: Bool
  public var owner: Bool
  public var last: Message?
  public var unread: Int
  public var blocked: String?
}

public struct Exchange: Codable, Hashable, Sendable {
  public var conversation: Conversation
  public var messages: [Message]
}

/// Un lieu à soi : le travail, l'école. Il reste sur le téléphone.
public struct OwnPlace: Codable, Hashable, Identifiable, Sendable {
  public var name: String
  public var point: Point
  public var detail: String
  public var id: String { name }
  public init(name: String, point: Point, detail: String = "") {
    self.name = name
    self.point = point
    self.detail = detail
  }
}

/// Le formulaire entier d'une annonce : un champ absent est un champ vide.
public struct Draft: Codable, Hashable, Sendable {
  public var deal = "rent"
  public var kind = "apartment"
  public var title = ""
  public var description = ""
  public var price: Int?
  public var advanceMonths: Int?
  public var depositMonths: Int?
  public var feeMonths: Int?
  public var surface: Int?
  public var rooms: Int?
  public var bedrooms: Int?
  public var bathrooms: Int?
  public var floor: Int?
  public var furnished = false
  public var features: [String] = []
  public var papers: String?
  public var hint = ""
  public var spot: Point?
  public var exact = false
  public var showPhone = true

  public init() {}

  public init(_ listing: Listing) {
    let card = listing.card
    deal = card.deal
    kind = card.kind
    title = card.title
    description = listing.description
    price = card.price
    advanceMonths = listing.advanceMonths
    depositMonths = listing.depositMonths
    feeMonths = listing.feeMonths
    surface = card.surface
    rooms = card.rooms
    bedrooms = card.bedrooms
    bathrooms = listing.bathrooms
    floor = listing.floor
    furnished = card.furnished
    features = listing.features
    papers = listing.papers
    hint = listing.hint
    spot = listing.mine?.spot
    exact = card.exact
    showPhone = listing.mine?.showPhone ?? true
  }

  /// Retire ce qui n'a plus de sens : un terrain n'a pas de chambres.
  public mutating func choose(kind: String) {
    self.kind = kind
    let allowed = Words.features(of: kind).map(\.key)
    features.removeAll { !allowed.contains($0) }
    guard kind == "land" else { return }
    rooms = nil
    bedrooms = nil
    bathrooms = nil
    floor = nil
    furnished = false
  }

  public mutating func choose(deal: String) {
    self.deal = deal
    if deal == "sale" {
      advanceMonths = nil
      depositMonths = nil
      feeMonths = nil
      furnished = false
    } else {
      papers = nil
    }
  }

  /// « Appartement 3 pièces à louer à Hamdallaye » : un départ, à corriger.
  public func suggestedTitle(locality: String?) -> String {
    let parts: [String?] = [
      Words.kind(kind).name,
      rooms.map { $0 > 1 ? "\($0) pièces" : "1 pièce" },
      kind == "land" ? surface.map { "de \($0) m²" } : nil,
      deal == "rent" ? "à louer" : "à vendre",
      locality.map { "à \($0)" },
    ]
    return String(parts.compactMap { $0 }.joined(separator: " ").prefix(90))
  }
}

/// Ce qu'on cherche. Les valeurs nulles ne filtrent pas.
public struct Search: Codable, Hashable, Sendable {
  public var deal = "rent"
  public var kinds: Set<String> = []
  public var priceMin: Int?
  public var priceMax: Int?
  public var surfaceMin: Int?
  public var surfaceMax: Int?
  public var rooms: Int?
  public var furnished = false
  public var features: Set<String> = []
  public var titled = false
  public var owners: String?
  public var sort = "recent"
  public var zone: Zone?
  /// Ouest, sud, est, nord : ce que la carte montre.
  public var box: [Double]?

  public init() {}

  /// Combien de réglages retirent des annonces, sans compter louer ou acheter ni l'endroit.
  public var filters: Int {
    [
      !kinds.isEmpty, priceMin != nil || priceMax != nil, surfaceMin != nil || surfaceMax != nil,
      rooms != nil, furnished, !features.isEmpty, titled, owners != nil,
    ].filter { $0 }.count
  }

  public var parameters: [(name: String, value: String)] {
    var list: [(name: String, value: String)] = [("deal", deal)]
    func put(_ name: String, _ value: (some CustomStringConvertible)?) {
      if let value { list.append((name, value.description)) }
    }
    if !kinds.isEmpty { put("kind", kinds.sorted().joined(separator: ",")) }
    put("priceMin", priceMin)
    put("priceMax", priceMax)
    put("surfaceMin", surfaceMin)
    put("surfaceMax", surfaceMax)
    put("rooms", rooms)
    if furnished { put("furnished", true) }
    if !features.isEmpty { put("features", features.sorted().joined(separator: ",")) }
    // Un titre foncier ne se demande que pour acheter.
    if titled && deal == "sale" { put("titled", true) }
    put("owners", owners)
    if let zone {
      put(zone.kind == "locality" ? "locality" : "zone", zone.id)
    } else {
      put("box", box?.map(\.description).joined(separator: ","))
    }
    return list
  }

  public var cleared: Search {
    var next = Search()
    next.deal = deal
    next.sort = sort
    next.zone = zone
    next.box = box
    return next
  }
}
