import Foundation
import Testing

@testable import EstateKit

@MainActor
struct StateTests {
  private let paper = Paper()

  init() {
    paper.on("GET listings", page([card()], total: 1))
    paper.on("GET listings/pins", #"{"pins":[{"id":"a1","point":{"latitude":12.63,"longitude":-8.02},"exact":false,"price":150000,"deal":"rent","kind":"apartment"}],"total":1}"#)
    paper.on("GET favorites", "[]")
    paper.on("GET conversations/unread", #"{"unread":2}"#)
  }

  @Test func `la session survit a la fermeture`() async throws {
    let folder = newFolder()
    let vault = MemoryVault()
    let first = estate(paper, folder: folder, vault: vault)
    await first.enter(try decode("{\"token\":\"jeton\",\"me\":\(AWA)}"))
    #expect(first.unread == 2)
    #expect(paper.calls("GET favorites").first?.token == "Bearer jeton")
    let again = estate(paper, folder: folder, vault: vault)
    #expect(again.me?.name == "Awa Coulibaly")
    for file in try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil) {
      #expect(!String(decoding: try Data(contentsOf: file), as: UTF8.self).contains("jeton"))
    }
    again.forget()
    #expect(estate(paper, folder: folder, vault: vault).me == nil)
  }

  @Test func `un jeton refuse ferme la session`() async throws {
    let shared = estate(paper)
    await shared.enter(try decode("{\"token\":\"vieux\",\"me\":\(AWA)}"))
    paper.on("GET my/listings", 401, #"{"code":"SIGNED_OUT","message":"Reconnectez-vous."}"#)
    await #expect(throws: Refused.self) { try await shared.api.mine() }
    for _ in 0..<200 where shared.me != nil { try await Task.sleep(for: .milliseconds(5)) }
    #expect(shared.me == nil)
  }

  @Test func `les favoris d'avant la connexion rejoignent le compte`() async throws {
    let shared = estate(paper)
    let found: Card = try decode(card("a1"))
    #expect(await shared.toggle(found) == nil)
    #expect(paper.count == 0)
    paper.on("PUT favorites/a1") { [paper] _ in
      paper.on("GET favorites", "[\(card("a1")),\(card("b2"))]")
      return ("", 204)
    }
    paper.on("GET favorites", "[\(card("b2"))]")
    await shared.enter(try decode("{\"token\":\"jeton\",\"me\":\(AWA)}"))
    #expect(Set(shared.favorites.map(\.id)) == ["a1", "b2"])
  }

  @Test func `un coeur refuse par le serveur revient en arriere`() async throws {
    let shared = estate(paper)
    await shared.enter(try decode("{\"token\":\"jeton\",\"me\":\(AWA)}"))
    paper.on("PUT favorites/a1", 404, #"{"code":"NOT_FOUND","message":"Cette annonce n'est plus en ligne."}"#)
    #expect(await shared.toggle(try decode(card())) == "Cette annonce n'est plus en ligne.")
    #expect(!shared.isKept("a1"))
  }

  @Test func `une panne se dit, et se reessaie`() async {
    let explore = ExploreModel(estate(paper))
    paper.cut("GET listings")
    await explore.refresh()
    #expect(explore.problem == "Pas de réseau. Réessayez dans un moment.")
    #expect(explore.cards == nil && !explore.busy)
    paper.on("GET listings", page([card()], total: 1))
    await explore.refresh()
    #expect(explore.problem == nil && explore.total == 1 && explore.pins.count == 1)
  }

  @Test func `une zone expiree laisse chercher partout`() async throws {
    let shared = estate(paper)
    shared.settings.search.zone = try decode(#"{"id":"z9","kind":"travel","label":"20 min","polygons":[],"approximate":false}"#)
    paper.on("GET listings") { request in
      request.url!.query!.contains("zone=") ? (#"{"code":"ZONE_GONE","message":"Cette zone a expiré."}"#, 410) : (page([card()], total: 1), 200)
    }
    let explore = ExploreModel(shared)
    await explore.refresh()
    #expect(explore.search.zone == nil && explore.total == 1 && !explore.busy)
    #expect(shared.settings.search.zone == nil)
  }

  @Test func `la liste charge sa suite sans doublon`() async {
    paper.on("GET listings") { request in
      request.url!.query!.contains("cursor=") ? (page([card("a1"), card("b2")], total: 2), 200) : (page([card("a1")], total: 2, next: "suite"), 200)
    }
    let explore = ExploreModel(estate(paper))
    await explore.refresh()
    await explore.loadMore()
    #expect(explore.cards?.map(\.id) == ["a1", "b2"])
    await explore.loadMore()
    #expect(paper.calls("GET listings").count == 2)
  }

  @Test func `passer de louer a acheter oublie le prix`() async {
    let explore = ExploreModel(estate(paper))
    var search = explore.search
    search.priceMax = 200_000
    await explore.change(search)
    search.deal = "sale"
    await explore.change(search)
    #expect(explore.search.priceMax == nil)
  }

  @Test func `publier enregistre chaque etape et revient au champ fautif`() async throws {
    let mine = "\"mine\":{\"showPhone\":true,\"reviewNote\":\"\",\"views\":0,\"calls\":0,\"favorites\":0,\"missing\":[]},"
    let draft = card().replacingOccurrences(of: "published", with: "draft")
    paper.on("POST my/listings", 201, listing(card: draft, extra: mine))
    let editor = EditorModel(estate(paper))
    await editor.next()
    #expect(editor.step == .place)
    let sent = try #require(paper.calls("POST my/listings").first?.body)
    #expect(sent.contains("\"deal\":\"rent\"") && !sent.contains("price"))
    #expect(!editor.canContinue)
    await editor.choose(spot: Point(12.6392, -8.0029))
    #expect(editor.canContinue && editor.described?.locality == "Hippodrome")

    paper.on("PUT my/listings/a1", 422, #"{"code":"INVALID","message":"À revoir.","fields":{"price":"Écrivez le prix en francs CFA."}}"#)
    await editor.next()
    #expect(editor.step == .price && editor.problem == nil)
    #expect(editor.fields["price"] == "Écrivez le prix en francs CFA.")

    paper.on("PUT my/listings/a1", listing(card: draft, extra: mine))
    paper.on("POST my/listings/a1/submit", listing(card: draft.replacingOccurrences(of: "draft", with: "pending"), extra: mine))
    editor.go(.review)
    await editor.next()
    #expect(editor.done && editor.listing?.card.status == "pending")
  }

  @Test func `une photo part en plusieurs morceaux`() async throws {
    paper.on("GET listings/a1", listing())
    paper.on("POST my/listings/a1/photos", 201, listing())
    let editor = EditorModel(estate(paper))
    await editor.load("a1")
    await editor.addPhotos([Data("jpeg".utf8)])
    let body = try #require(paper.calls("POST my/listings/a1/photos").first?.body)
    #expect(body.contains("name=\"photo\"") && body.contains("\r\n\r\njpeg\r\n--"))
    #expect(editor.sending == 0 && editor.problem == nil)
  }

  @Test func `un numero avec un plus arrive entier`() async throws {
    _ = try await estate(paper).api.listings(Search(), cursor: "a+b/c=")
    #expect(try #require(paper.calls("GET listings").first).query.contains("cursor=a%2Bb"))
  }
}
