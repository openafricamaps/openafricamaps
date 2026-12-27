import Foundation
import Observation

/// Ce qu'on cherche et ce qu'on a trouvé, pour la carte et pour la liste.
@MainActor
@Observable
public final class ExploreModel {
  public private(set) var search: Search
  public private(set) var pins: [Pin] = []
  public private(set) var cards: [Card]?
  public private(set) var total: Int?
  public private(set) var problem: String?
  public private(set) var busy = false
  public private(set) var more = false
  /// L'annonce dont on a touché l'épingle.
  public private(set) var chosen: Card?

  private let estate: Estate
  @ObservationIgnored private var next: String?
  @ObservationIgnored private var round = 0

  public init(_ estate: Estate) {
    self.estate = estate
    search = estate.settings.search
  }

  public func change(_ wanted: Search) async {
    var wanted = wanted
    // Un prix d'achat n'a pas de sens pour un loyer : il viderait la liste en silence.
    if wanted.deal != search.deal {
      wanted.priceMin = nil
      wanted.priceMax = nil
      wanted.furnished = false
      wanted.titled = false
    }
    search = wanted
    estate.settings.search = wanted
    chosen = nil
    await refresh()
  }

  public func refresh() async {
    round += 1
    let mine = round
    let asked = search
    busy = true
    do {
      async let found = estate.api.listings(asked)
      async let map = estate.api.pins(asked)
      let (page, points) = try await (found, map)
      // Une recherche plus récente est partie : celle-ci ne compte plus.
      guard mine == round else { return }
      cards = page.listings
      total = page.total
      next = page.next
      pins = points.pins
      problem = nil
    } catch {
      guard mine == round else { return }
      // Une zone de trajet ne se garde que quelques jours : on cherche alors partout.
      if let refused = error as? Refused, refused.status == 410 {
        var everywhere = asked
        everywhere.zone = nil
        return await change(everywhere)
      }
      problem = sentence(for: error)
    }
    busy = false
  }

  public func loadMore() async {
    guard let cursor = next, !more, !busy else { return }
    more = true
    defer { more = false }
    let asked = search
    do {
      let page = try await estate.api.listings(asked, cursor: cursor)
      guard asked == search else { return }
      let known = cards ?? []
      cards = known + page.listings.filter { card in !known.contains { $0.id == card.id } }
      next = page.next
    } catch {
      problem = sentence(for: error)
    }
  }

  public func choose(_ id: String?) async {
    guard let id else {
      chosen = nil
      return
    }
    if let card = cards?.first(where: { $0.id == id }) {
      chosen = card
    } else if let listing = try? await estate.api.listing(id) {
      chosen = listing.card
    }
  }

  /// Combien d'annonces donneraient ces réglages. Nil si on ne sait pas.
  public func count(_ draft: Search) async -> Int? { try? await estate.api.listings(draft, size: 1).total }

  public func use(zone ask: () async throws -> Zone) async -> String? {
    do {
      var wanted = search
      wanted.zone = try await ask()
      wanted.box = nil
      await change(wanted)
      return nil
    } catch {
      return sentence(for: error)
    }
  }
}
