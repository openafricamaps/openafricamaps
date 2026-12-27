import Foundation
import Testing

@testable import EstateKit

struct WordsTests {
  private let bamako = TimeZone(identifier: "Africa/Bamako")!
  private func plain(_ text: String) -> String { text.replacingOccurrences(of: "\u{202F}", with: " ") }

  @Test func `les prix se lisent en francs`() throws {
    #expect(plain(Words.francs(1_250_000)) == "1 250 000 F")
    #expect(plain(Words.price(try decode(card()))) == "150 000 F / mois")
    #expect(plain(Words.price(try decode(card(deal: "sale", price: 45_000_000)))) == "45 000 000 F")
    #expect(Words.price(try decode(card(price: nil))) == "Prix à venir")
    #expect([235_000, 1_000_000, 12_500_000, 250_400_000].map(Words.shortPrice) == ["235 k", "1 M", "12,5 M", "250 M"])
  }

  @Test func `les comptes, les distances et les numeros`() {
    #expect((0...2).map { Words.plural($0, "bien") } == ["0 bien", "1 bien", "2 biens"])
    #expect([350, 1000, 4300, 12_700].map(Words.meters) == ["350 m", "1 km", "4,3 km", "12 km"])
    #expect(Words.phone("+22370000001") == "+223 70 00 00 01")
    #expect(Words.phone("+33612345678") == "+33612345678")
    #expect(["1042", "n° 1042", " N°1042 "].map(Words.listingNumber) == [1042, 1042, 1042])
    #expect(["ACI 2000", "10", "rue 14", ""].compactMap(Words.listingNumber).isEmpty)
  }

  @Test func `les dates s'ecrivent en francais`() {
    let visit = Date(timeIntervalSince1970: 1_798_538_400)  // 29 décembre 2026, 10 h UTC
    #expect(Words.visit(visit, zone: bamako) == "mardi 29 décembre à 10h00")
    #expect(Words.day(visit, zone: bamako) == "29 décembre 2026")
    #expect(Words.when(visit, now: visit.addingTimeInterval(600), zone: bamako) == "10:00")
    #expect(Words.when(visit, now: visit.addingTimeInterval(3 * 86_400), zone: bamako) == "mardi")
    #expect(Words.since(visit, now: visit.addingTimeInterval(1200)) == "moins d'une heure")
    #expect(Words.since(visit, now: visit.addingTimeInterval(3 * 86_400)) == "3 jours")
    #expect(Words.since(visit, now: visit.addingTimeInterval(100 * 86_400)) == "3 mois")
  }

  @Test func `l'entree additionne avance, caution et frais`() throws {
    let found: Listing = try decode(listing())
    let parts = Words.moveIn(found)
    #expect(parts.map(\.name) == ["2 mois d'avance", "2 mois de caution", "1 mois de frais d'agence"])
    #expect(parts.map(\.amount).reduce(0, +) == found.moveIn)
  }

  @Test func `le prix se compare aux biens semblables`() throws {
    func text(_ median: Int) throws -> String? {
      let found: Listing = try decode(listing(extra: "\"market\":{\"median\":\(median),\"count\":8,\"perSquareMeter\":false},"))
      return Words.market(found).map(plain)
    }
    #expect(try text(200_000) == "25 % sous le prix médian de 8 biens semblables (200 000 F).")
    #expect(try text(100_000) == "50 % au-dessus du prix médian de 8 biens semblables (100 000 F).")
    #expect(try text(155_000) == "Proche du prix médian de 8 biens semblables (155 000 F).")
    #expect(Words.market(try decode(listing())) == nil)
  }

  @Test func `la recherche n'envoie que ce qui filtre`() throws {
    #expect(Search().parameters.map(\.name) == ["deal"])
    var search = Search()
    search.kinds = ["house", "apartment"]
    search.priceMax = 200_000
    search.titled = true
    search.box = [-8.1, 12.5, -7.9, 12.7]
    let sent = search.parameters.map { "\($0.name)=\($0.value)" }
    #expect(sent == ["deal=rent", "kind=apartment,house", "priceMax=200000", "box=-8.1,12.5,-7.9,12.7"])
    #expect(search.filters == 3)
    #expect(search.cleared.filters == 0 && search.cleared.box == search.box)
    search.zone = try decode(#"{"id":"l1","kind":"locality","label":"Hamdallaye","polygons":[],"approximate":false}"#)
    #expect(search.parameters.last?.name == "locality")
    search.zone?.kind = "travel"
    #expect(search.parameters.last?.name == "zone")
  }

  @Test func `les contours passent de longitude, latitude a des points`() throws {
    let zone: Zone = try decode(#"{"id":"z","kind":"drawn","label":"Ma zone","polygons":[[[[-8.0,12.6],[-7.9,12.6],[-7.9,12.7]],[[-7.95,12.62]]]],"approximate":false}"#)
    #expect(zone.shapes.first?.outline.first == Point(12.6, -8.0))
    #expect(zone.shapes.first?.holes.count == 1)
    #expect(circle(Point(12.63, -8.02)).outline.count == 49)
    #expect(thin(Array(0..<1000), most: 300).count == 300)
    #expect(thin([1, 2, 3], most: 300) == [1, 2, 3])
  }

  @Test func `une annonce qui change de type perd ce qui n'a plus de sens`() {
    var draft = Draft()
    draft.rooms = 3
    draft.features = ["water", "air_conditioning"]
    draft.advanceMonths = 2
    draft.choose(kind: "land")
    #expect(draft.rooms == nil && draft.features == ["water"] && draft.advanceMonths == 2)
    draft.choose(deal: "sale")
    draft.surface = 400
    #expect(draft.advanceMonths == nil)
    #expect(draft.suggestedTitle(locality: "Niamana") == "Terrain de 400 m² à vendre à Niamana")
  }
}
