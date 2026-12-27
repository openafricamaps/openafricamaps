import Foundation

/// Un choix : sa valeur pour le serveur, son nom, son icône Iconsax.
public struct Named: Hashable, Identifiable, Sendable {
  public var key: String
  public var name: String
  public var icon: String
  public var id: String { key }
}

/// Les textes de l'application, en français.
public enum Words {
  public static let kinds = [
    Named(key: "apartment", name: "Appartement", icon: "building"),
    Named(key: "house", name: "Maison", icon: "house_2"),
    Named(key: "land", name: "Terrain", icon: "maximize_3"),
    Named(key: "office", name: "Bureaux", icon: "briefcase"),
    Named(key: "shop", name: "Boutique", icon: "shop"),
  ]
  public static func kind(_ key: String) -> Named { kinds.first { $0.key == key } ?? kinds[0] }

  public static let features = [
    Named(key: "water", name: "Eau courante", icon: "drop"),
    Named(key: "electricity", name: "Électricité", icon: "flash_1"),
    Named(key: "prepaid_meter", name: "Compteur à carte", icon: "box_1"),
    Named(key: "borehole", name: "Forage", icon: "drop"),
    Named(key: "generator", name: "Groupe électrogène", icon: "flash_1"),
    Named(key: "solar", name: "Panneaux solaires", icon: "sun_1"),
    Named(key: "air_conditioning", name: "Climatisation", icon: "wind"),
    Named(key: "internet", name: "Internet", icon: "wifi"),
    Named(key: "parking", name: "Stationnement", icon: "car"),
    Named(key: "courtyard", name: "Cour", icon: "home_2"),
    Named(key: "garden", name: "Jardin", icon: "tree"),
    Named(key: "terrace", name: "Terrasse", icon: "sun_1"),
    Named(key: "guard", name: "Gardien", icon: "security_user"),
    Named(key: "kitchen", name: "Cuisine équipée", icon: "home_2"),
    Named(key: "fenced", name: "Clôturé", icon: "lock_1"),
    Named(key: "paved_road", name: "Rue goudronnée", icon: "routing_2"),
  ]
  private static let onLand: Set<String> = ["water", "electricity", "borehole", "fenced", "paved_road"]
  public static func features(of kind: String) -> [Named] { kind == "land" ? features.filter { onLand.contains($0.key) } : features }

  public static let papers = [
    Named(key: "title_deed", name: "Titre foncier", icon: "document_text"),
    Named(key: "occupancy_permit", name: "Permis d'occuper", icon: "document_text"),
    Named(key: "allotment_letter", name: "Lettre d'attribution", icon: "document_text"),
    Named(key: "none", name: "Aucun papier", icon: "document_text"),
  ]
  public static let reasons = [
    Named(key: "scam", name: "C'est une arnaque", icon: "flag"),
    Named(key: "taken", name: "Le bien est déjà pris", icon: "flag"),
    Named(key: "wrong_price", name: "Le prix n'est pas le bon", icon: "flag"),
    Named(key: "wrong_place", name: "L'endroit n'est pas le bon", icon: "flag"),
    Named(key: "stolen_photos", name: "Les photos viennent d'ailleurs", icon: "flag"),
    Named(key: "other", name: "Autre chose", icon: "flag"),
  ]
  private static let statuses = [
    "draft": "Brouillon", "pending": "En relecture", "published": "En ligne", "paused": "En pause",
    "rejected": "À corriger", "suspended": "Retirée", "closed": "Conclue", "expired": "Expirée",
  ]
  public static func status(_ key: String) -> String { statuses[key] ?? key }

  private static let around = [
    "education-ecole": ("École", "building_4"), "marche-commerce": ("Marché", "shop"),
    "sante-clinique": ("Centre de santé", "security_user"), "pharmacie": ("Pharmacie", "add_square"),
    "lieu-de-culte": ("Lieu de culte", "moon"), "station-service": ("Station-service", "car"),
  ]
  public static func around(_ category: String) -> (name: String, icon: String) { around[category] ?? (category, "location") }

  /// Ce qui manque à une annonce, dans l'ordre du serveur.
  private static let missing = [
    "photos": "Une photo", "spot": "L'endroit", "price": "Le prix", "surface": "La surface", "rooms": "Les pièces",
    "title": "Un titre", "description": "Une description", "depositMonths": "La caution", "papers": "Les papiers",
  ]
  public static func missing(_ field: String) -> String { missing[field] ?? field }

  // MARK: Nombres

  /// « 1 250 000 », avec l'espace fine des nombres français.
  public static func digits(_ value: Int) -> String {
    var text = ""
    for (index, digit) in String(abs(value)).reversed().enumerated() {
      if index > 0 && index % 3 == 0 { text.append("\u{202F}") }
      text.append(digit)
    }
    return (value < 0 ? "-" : "") + String(text.reversed())
  }
  public static func francs(_ value: Int) -> String { "\(digits(value)) F" }
  public static func plural(_ count: Int, _ one: String, _ many: String? = nil) -> String {
    "\(digits(count)) \(count < 2 ? one : many ?? one + "s")"
  }
  public static func meters(_ value: Int) -> String {
    if value < 1000 { return "\(value) m" }
    let tenths = value % 1000 / 100
    return "\(value / 1000)\(tenths == 0 || value >= 10_000 ? "" : ",\(tenths)") km"
  }

  /// Le prix d'une épingle : « 235 k », « 12,5 M ».
  public static func shortPrice(_ price: Int) -> String {
    if price >= 100_000_000 { return "\(price / 1_000_000) M" }
    if price >= 1_000_000 {
      let tenths = price / 100_000 % 10
      return "\(price / 1_000_000)\(tenths == 0 ? "" : ",\(tenths)") M"
    }
    return "\(price / 1000) k"
  }
  public static func price(_ card: Card) -> String {
    guard let price = card.price else { return "Prix à venir" }
    return francs(price) + (card.deal == "rent" ? " / mois" : "")
  }
  public static func facts(_ card: Card) -> String {
    [card.rooms.map { plural($0, "pièce") }, card.surface.map { "\(digits($0)) m²" }, card.locality].compactMap { $0 }.joined(separator: ", ")
  }
  public static func phone(_ number: String) -> String {
    guard number.hasPrefix("+22"), number.count == 12 else { return number }
    let digits = Array(number.dropFirst(4))
    return number.prefix(4) + " " + stride(from: 0, to: 8, by: 2).map { String(digits[$0...($0 + 1)]) }.joined(separator: " ")
  }

  /// Ce qu'il faut réunir pour entrer, ligne par ligne.
  public static func moveIn(_ listing: Listing) -> [(name: String, amount: Int)] {
    guard let rent = listing.card.price else { return [] }
    let parts = [(listing.advanceMonths, "d'avance"), (listing.depositMonths, "de caution"), (listing.feeMonths, "de frais d'agence")]
    return parts.compactMap { months, name in
      guard let months, months > 0 else { return nil }
      return ("\(months) mois \(name)", rent * months)
    }
  }

  /// Le prix, comparé aux biens semblables du site.
  public static func market(_ listing: Listing) -> String? {
    guard let market = listing.market, let price = listing.card.price, market.median > 0 else { return nil }
    var own = price
    if market.perSquareMeter {
      guard let surface = listing.card.surface, surface > 0 else { return nil }
      own = price / surface
    }
    let gap = (own - market.median) * 100 / market.median
    let word = gap <= -10 ? "\(-gap) % sous le prix médian" : gap >= 10 ? "\(gap) % au-dessus du prix médian" : "Proche du prix médian"
    return "\(word) de \(market.count) biens semblables (\(francs(market.median))\(market.perSquareMeter ? " le m²" : ""))."
  }

  /// Le numéro d'une plaque : « 1042 », « n° 1042 ».
  public static func listingNumber(_ typed: String) -> Int? {
    var text = typed.lowercased().filter { !$0.isWhitespace }
    for mark in ["n°", "no"] where text.hasPrefix(mark) { text.removeFirst(2) }
    guard (3...7).contains(text.count), text.allSatisfy({ $0.isASCII && $0.isNumber }) else { return nil }
    return Int(text)
  }

  // MARK: Dates

  public static func day(_ date: Date, zone: TimeZone = .current) -> String { format("d MMMM yyyy", date, zone) }
  public static func visit(_ date: Date, zone: TimeZone = .current) -> String { format("EEEE d MMMM 'à' H'h'mm", date, zone) }

  /// L'heure pour aujourd'hui, le jour pour cette semaine, la date au-delà.
  public static func when(_ date: Date, now: Date = Date(), zone: TimeZone = .current) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    if calendar.isDate(date, inSameDayAs: now) { return format("HH:mm", date, zone) }
    return format(now.timeIntervalSince(date) < 6 * 86_400 ? "EEEE" : "d MMM", date, zone)
  }
  public static func since(_ date: Date, now: Date = Date()) -> String {
    let hours = Int(now.timeIntervalSince(date) / 3600)
    if hours < 1 { return "moins d'une heure" }
    if hours < 24 { return "\(hours) h" }
    return hours < 60 * 24 ? plural(hours / 24, "jour") : "\(hours / 24 / 30) mois"
  }
  private static func format(_ pattern: String, _ date: Date, _ zone: TimeZone) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "fr_FR")
    formatter.timeZone = zone
    formatter.dateFormat = pattern
    return formatter.string(from: date)
  }

  /// Ce qu'une conversation dit en une ligne.
  public static func summary(_ message: Message, zone: TimeZone = .current) -> String {
    let said =
      switch (message.visitAt, message.visitAnswer) {
      case (nil, _): message.text
      case (let at?, "accepted"): "Visite acceptée, \(visit(at, zone: zone))"
      case (_, "declined"): "Visite refusée"
      case (let at?, _): "Visite demandée, \(visit(at, zone: zone))"
      }
    return message.mine ? "Vous : \(said)" : said
  }
}

/// Le cercle où se trouve un bien dont la position est approximative.
public func circle(_ center: Point, meters: Double = 350) -> Zone.Shape {
  let width = 111_195 * cos(center.latitude * .pi / 180)
  let outline = (0...48).map { step in
    let angle = Double(step) / 48 * 2 * .pi
    return Point(center.latitude + meters * cos(angle) / 111_195, center.longitude + meters * sin(angle) / width)
  }
  return Zone.Shape(id: "circle", outline: outline)
}

/// Garde au plus `most` points, répartis sur tout le trait.
public func thin<T>(_ points: [T], most: Int) -> [T] {
  points.count <= most ? points : (0..<most).map { points[$0 * points.count / most] }
}
