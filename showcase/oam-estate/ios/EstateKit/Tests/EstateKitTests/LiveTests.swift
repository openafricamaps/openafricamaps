import Foundation
import Testing

@testable import EstateKit

private let server = ProcessInfo.processInfo.environment["ESTATE_LIVE"]

/// Contre un vrai serveur rempli par `demo --fresh` : ESTATE_LIVE=http://… swift test
@MainActor
@Suite(.enabled(if: server != nil), .serialized)
struct LiveTests {
  private func open() throws -> Estate {
    Estate(base: try #require(URL(string: server ?? "")), folder: newFolder(), vault: MemoryVault(), guide: PaperGuide())
  }

  private func enter(_ shared: Estate, _ phone: String) async throws {
    let sent = try await shared.api.askCode(phone)
    await shared.enter(try await shared.api.signIn(phone: sent.phone, code: try #require(sent.screenCode), name: nil, kind: nil))
  }

  @Test func `chercher et lire comme l'application`() async throws {
    let shared = try open()
    let explore = ExploreModel(shared)
    await explore.refresh()
    #expect(explore.problem == nil)
    let cards = try #require(explore.cards)
    #expect(cards.count == 20 && explore.pins.count == explore.total)
    await explore.loadMore()
    #expect(explore.cards?.count == explore.total)
    let hit = try #require(try await shared.api.localities("badala", deal: "rent").first)
    #expect(await explore.use(zone: { try await shared.api.locality(hit.id) }) == nil)
    #expect(explore.total == hit.count && explore.search.zone?.shapes.isEmpty == false)
    let found = try await shared.api.listing(cards[0].id)
    #expect(found.photos.count == found.card.photoCount)
    #expect(try await shared.api.numbered(found.card.number)?.id == found.id)
  }

  @Test func `publier un terrain jusqu'a la relecture`() async throws {
    let shared = try open()
    try await enter(shared, "+22300000010")
    let editor = EditorModel(shared)
    editor.draft.choose(kind: "land")
    editor.draft.choose(deal: "sale")
    await editor.next()
    editor.draft.spot = Point(12.6392, -8.0029)
    editor.draft.surface = 400
    editor.draft.papers = "title_deed"
    editor.draft.price = 14_000_000
    editor.draft.title = "Terrain clôturé de 400 m²"
    editor.draft.description = "Un terrain plat, clôturé, avec l'eau et le courant dans la rue."
    await editor.next()
    #expect(editor.problem == nil && editor.fields.isEmpty)
    #expect(editor.missing == ["photos"])
    #expect(editor.listing?.card.locality != nil)
    let id = try #require(editor.listing?.id)
    try await shared.api.delete(id)
    #expect(try await !shared.api.mine().contains { $0.id == id })
  }

  @Test func `ecrire, proposer une visite et la voir acceptee`() async throws {
    let seeker = try open()
    let owner = try open()
    try await enter(owner, "+22300000012")
    let theirs = try #require(try await owner.api.mine().first { $0.status == "published" })
    try await enter(seeker, "+22300000001")
    let written = try await seeker.api.write(theirs.id, "Bonjour, est-il libre ?")
    let id = written.conversation.id
    let asked = try await seeker.api.askVisit(id, at: Date().addingTimeInterval(2 * 86_400))
    let visit = try #require(asked.messages.last)
    #expect(visit.visitAt != nil)
    let answered = try await owner.api.answerVisit(visit.id, accepted: true)
    #expect(answered.messages.last { $0.id == visit.id }?.visitAnswer == "accepted")
    #expect(try await owner.api.unread() >= 0)
  }
}
