import Foundation

@testable import EstateKit

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

/// Un serveur de papier : chaque test dit ce qu'il répond, et lit ce qu'il a reçu.
final class Paper: Transport, @unchecked Sendable {
  struct Call: Sendable {
    var name: String
    var query: String
    var body: String
    var token: String?
  }
  typealias Answer = @Sendable (URLRequest) throws -> (String, Int)

  private let lock = NSLock()
  private var answers: [String: Answer] = [:]
  private var received: [Call] = []

  func on(_ name: String, _ body: String) { on(name, 200, body) }
  func on(_ name: String, _ status: Int, _ body: String) { on(name) { _ in (body, status) } }
  func on(_ name: String, _ answer: @escaping Answer) { lock.withLock { answers[name] = answer } }
  func cut(_ name: String) { on(name) { _ in throw URLError(.notConnectedToInternet) } }
  func calls(_ name: String) -> [Call] { lock.withLock { received.filter { $0.name == name } } }
  var count: Int { lock.withLock { received.count } }

  func send(_ request: URLRequest) async throws -> (Data, Int) {
    let url = request.url!
    let name = "\(request.httpMethod!) \(url.path.replacingOccurrences(of: "/v1/", with: ""))"
    let answer = lock.withLock {
      received.append(
        Call(
          name: name, query: url.query ?? "", body: String(decoding: request.httpBody ?? Data(), as: UTF8.self),
          token: request.value(forHTTPHeaderField: "Authorization")))
      return answers[name]
    }
    guard let answer else { return (Data(#"{"code":"NOT_FOUND","message":"Cette page n'existe pas."}"#.utf8), 404) }
    let (body, status) = try answer(request)
    return (Data(body.utf8), status)
  }
}

struct PaperGuide: Guide {
  var answer: Described? = Described(locality: "Hippodrome", address: "À 40 m au nord de la pharmacie")
  func describe(_ point: Point) async -> Described? { answer }
}

func card(_ id: String = "a1", deal: String = "rent", price: Int? = 150_000, extra: String = "") -> String {
  """
  {"id":"\(id)","number":1042,"status":"published","deal":"\(deal)","kind":"apartment","title":"Appartement 3 pièces à Hamdallaye",
  \(price.map { "\"price\":\($0)," } ?? "")"surface":80,"rooms":3,"furnished":false,"locality":"Hamdallaye","area":"Bamako",
  "point":{"latitude":12.63,"longitude":-8.02},"exact":false,"photoCount":0,"publishedAt":"2026-12-20T09:00:00.123456Z",
  \(extra)"agency":false,"favorite":false,"demo":true}
  """
}

func listing(_ id: String = "a1", card text: String? = nil, extra: String = "") -> String {
  """
  {"card":\(text ?? card(id)),"description":"Un appartement clair.","advanceMonths":2,"depositMonths":2,"feeMonths":1,"moveIn":750000,"floor":1,
  "features":["water"],"hint":"","landmark":"","plusCode":"","photos":[],"owner":{"id":"o1","name":"Moussa Diarra","kind":"person","since":"2026-01-05T08:00:00Z","listings":3},
  \(extra)"hasPhone":true}
  """
}

func page(_ cards: [String], total: Int, next: String? = nil) -> String {
  "{\"listings\":[\(cards.joined(separator: ","))],\"total\":\(total)\(next.map { ",\"next\":\"\($0)\"" } ?? "")}"
}

let AWA = #"{"id":"m1","phone":"+22370000001","name":"Awa Coulibaly","kind":"person","role":"member","whatsapp":false,"demo":true}"#

@MainActor
func estate(_ paper: Paper, folder: URL? = nil, vault: MemoryVault = MemoryVault(), guide: PaperGuide = PaperGuide()) -> Estate {
  Estate(
    base: URL(string: "http://estate.test")!, folder: folder ?? newFolder(), vault: vault, guide: guide, transport: paper)
}

func newFolder() -> URL { FileManager.default.temporaryDirectory.appendingPathComponent("estate-\(UUID().uuidString)") }

func decode<T: Decodable>(_ text: String) throws -> T { try JSON.decoder.decode(T.self, from: Data(text.utf8)) }
