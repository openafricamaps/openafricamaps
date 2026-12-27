import Foundation

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

/// Le serveur a refusé, avec une phrase à montrer telle quelle.
public struct Refused: Error, Equatable {
  public var status: Int
  public var code: String
  public var message: String
  public var fields: [String: String]
}

/// Envoie une requête. Un test met le sien à la place d'`URLSession`.
public protocol Transport: Sendable {
  func send(_ request: URLRequest) async throws -> (Data, Int)
}

public struct NetworkTransport: Transport {
  private let session: URLSession

  public init() {
    let settings = URLSessionConfiguration.ephemeral
    settings.timeoutIntervalForRequest = 25
    session = URLSession(configuration: settings)
  }

  public func send(_ request: URLRequest) async throws -> (Data, Int) {
    let (data, response) = try await session.data(for: request)
    return (data, (response as? HTTPURLResponse)?.statusCode ?? 0)
  }
}

/// Le serveur d'OAM-Estate. Une panne de réseau lève une `URLError`, un refus un `Refused`.
public struct EstateAPI: Sendable {
  public let base: URL
  private let transport: any Transport
  private let token: @Sendable () -> String?
  private let onSignedOut: @Sendable () -> Void

  public init(
    base: URL, transport: any Transport = NetworkTransport(), token: @escaping @Sendable () -> String? = { nil },
    onSignedOut: @escaping @Sendable () -> Void = {}
  ) {
    self.base = base
    self.transport = transport
    self.token = token
    self.onSignedOut = onSignedOut
  }

  public func photo(_ path: String) -> URL? { URL(string: path, relativeTo: base)?.absoluteURL }

  // MARK: Chercher

  public func listings(_ search: Search, cursor: String? = nil, size: Int = 20) async throws -> Page {
    var query = search.parameters + [("sort", search.sort), ("size", "\(size)")]
    if let cursor { query.append(("cursor", cursor)) }
    return try await get("listings", query)
  }

  public func pins(_ search: Search) async throws -> Pins { try await get("listings/pins", search.parameters) }
  public func numbered(_ number: Int) async throws -> Card? {
    let page: Page = try await get("listings", [("number", "\(number)")])
    return page.listings.first
  }
  public func listing(_ id: String) async throws -> Listing { try await get("listings/\(id)") }
  public func around(_ id: String) async throws -> [Around] { try await get("listings/\(id)/around") }
  public func trip(_ id: String, from: Point, mode: String) async throws -> Trip {
    try await post("listings/\(id)/trip", TripBody(from: from, mode: mode))
  }
  public func localities(_ typed: String, deal: String) async throws -> [LocalityHit] {
    try await get("localities", [("q", typed), ("deal", deal)])
  }
  public func locality(_ id: String) async throws -> Zone { try await get("localities/\(id)") }
  public func travelZone(from: Point, name: String, minutes: Int, mode: String) async throws -> Zone {
    try await post("zones/travel", TravelBody(from: from, name: name, minutes: minutes, mode: mode))
  }
  public func drawnZone(_ points: [Point]) async throws -> Zone { try await post("zones/drawn", ["points": points]) }

  // MARK: Le compte

  public func askCode(_ phone: String) async throws -> CodeSent { try await post("sign-in/code", ["phone": phone]) }
  public func signIn(phone: String, code: String, name: String?, kind: String?) async throws -> SignedIn {
    try await post("sign-in", ["phone": phone, "code": code, "name": name, "kind": kind].compactMapValues { $0 })
  }
  public func signOut() async throws { try await run("POST", "sign-out") }
  public func me() async throws -> Me { try await get("me") }
  public func updateMe(name: String, kind: String, whatsapp: Bool) async throws -> Me {
    try await decode(call("PATCH", "me", body: encode(ProfileBody(name: name, kind: kind, whatsapp: whatsapp))))
  }
  public func deleteMe() async throws { try await run("DELETE", "me") }
  public func favorites() async throws -> [Card] { try await get("favorites") }
  public func favorite(_ id: String, kept: Bool) async throws { try await run(kept ? "PUT" : "DELETE", "favorites/\(id)") }

  // MARK: Mes annonces

  public func mine() async throws -> [Card] { try await get("my/listings") }
  public func create(_ draft: Draft) async throws -> Listing { try await post("my/listings", draft) }
  public func edit(_ id: String, _ draft: Draft) async throws -> Listing {
    try await decode(call("PUT", "my/listings/\(id)", body: encode(draft)))
  }
  public func delete(_ id: String) async throws { try await run("DELETE", "my/listings/\(id)") }

  /// `submit`, `pause`, `resume`, `close` ou `renew`.
  public func act(_ id: String, _ action: String) async throws -> Listing { try await decode(call("POST", "my/listings/\(id)/\(action)")) }

  public func addPhoto(_ id: String, jpeg: Data) async throws -> Listing {
    let limit = "estate-\(UUID().uuidString)"
    var body = Data("--\(limit)\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"photo.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n".utf8)
    body.append(jpeg)
    body.append(Data("\r\n--\(limit)--\r\n".utf8))
    return try await decode(call("POST", "my/listings/\(id)/photos", body: body, type: "multipart/form-data; boundary=\(limit)"))
  }
  public func sortPhotos(_ id: String, _ photos: [String]) async throws -> Listing {
    try await decode(call("PUT", "my/listings/\(id)/photos", body: encode(["photos": photos])))
  }
  public func removePhoto(_ id: String, _ photo: String) async throws -> Listing {
    try await decode(call("DELETE", "my/listings/\(id)/photos/\(photo)"))
  }

  // MARK: Les échanges

  public func phone(_ id: String) async throws -> PhoneNumber { try await decode(call("POST", "listings/\(id)/phone")) }
  public func write(_ id: String, _ text: String) async throws -> Exchange { try await post("listings/\(id)/messages", ["text": text]) }
  public func report(_ id: String, reason: String, details: String) async throws {
    _ = try await call("POST", "listings/\(id)/reports", body: encode(["reason": reason, "details": details]))
  }
  public func conversations() async throws -> [Conversation] { try await get("conversations") }
  public func unread() async throws -> Int { (try await get("conversations/unread") as [String: Int])["unread"] ?? 0 }
  public func exchange(_ id: String) async throws -> Exchange { try await get("conversations/\(id)") }
  public func reply(_ id: String, _ text: String) async throws -> Exchange { try await post("conversations/\(id)/messages", ["text": text]) }
  public func askVisit(_ id: String, at: Date) async throws -> Exchange { try await post("conversations/\(id)/messages", ["visitAt": at]) }
  public func answerVisit(_ message: Int, accepted: Bool) async throws -> Exchange { try await post("visits/\(message)/answer", ["accepted": accepted]) }
  public func block(_ id: String, _ blocked: Bool) async throws -> Exchange { try await post("conversations/\(id)/block", ["blocked": blocked]) }

  // MARK: Le transport

  private struct TripBody: Encodable { var from: Point, mode: String }
  private struct TravelBody: Encodable { var from: Point, name: String, minutes: Int, mode: String }
  private struct ProfileBody: Encodable { var name: String, kind: String, whatsapp: Bool }
  private struct Refusal: Decodable { var code: String, message: String, fields: [String: String]? }

  private func get<T: Decodable>(_ path: String, _ query: [(name: String, value: String)] = []) async throws -> T {
    try await decode(call("GET", path, query: query))
  }
  private func post<T: Decodable>(_ path: String, _ body: some Encodable) async throws -> T { try await decode(call("POST", path, body: encode(body))) }
  private func run(_ method: String, _ path: String) async throws { _ = try await call(method, path) }

  private func call(
    _ method: String, _ path: String, query: [(name: String, value: String)] = [], body: Data? = nil, type: String = "application/json"
  ) async throws -> Data {
    var address = URLComponents(url: base.appendingPathComponent("v1/\(path)"), resolvingAgainstBaseURL: false)!
    if !query.isEmpty { address.queryItems = query.map { URLQueryItem(name: $0.name, value: $0.value) } }
    // `URLComponents` laisse passer « + », que le serveur lirait comme une espace.
    address.percentEncodedQuery = address.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
    var request = URLRequest(url: address.url!)
    request.httpMethod = method
    request.httpBody = body
    if body != nil { request.setValue(type, forHTTPHeaderField: "Content-Type") }
    let token = token()
    if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
    let (data, status) = try await transport.send(request)
    if (200..<300).contains(status) { return data }
    if status == 401 && token != nil { onSignedOut() }
    let refusal = try? JSONDecoder().decode(Refusal.self, from: data)
    throw Refused(status: status, code: refusal?.code ?? "FAILED", message: refusal?.message ?? "Une erreur est survenue.", fields: refusal?.fields ?? [:])
  }

  private func encode(_ value: some Encodable) throws -> Data { try JSON.encoder.encode(value) }
  private func decode<T: Decodable>(_ data: Data) throws -> T {
    // Un portail Wi-Fi répond « 200 » avec sa propre page : pour l'application, c'est une panne de réseau.
    do { return try JSON.decoder.decode(T.self, from: data) } catch { throw URLError(.cannotParseResponse) }
  }
}

/// Les dates du serveur ont, ou n'ont pas, de fractions de seconde.
public enum JSON {
  public static var decoder: JSONDecoder {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .custom { source in
      let text = try source.singleValueContainer().decode(String.self)
      if let date = date(text) { return date }
      throw DecodingError.dataCorrupted(.init(codingPath: source.codingPath, debugDescription: "Date illisible : \(text)"))
    }
    return decoder
  }

  public static var encoder: JSONEncoder {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
    encoder.dateEncodingStrategy = .iso8601
    return encoder
  }

  /// Le serveur écrit jusqu'à neuf décimales, et Foundation n'en lit que trois.
  static func date(_ text: String) -> Date? {
    guard let dot = text.firstIndex(of: "."), text.hasSuffix("Z") else { return try? Date(text, strategy: .iso8601) }
    guard let whole = try? Date(text[..<dot] + "Z", strategy: .iso8601), let part = Double("0\(text[dot...].dropLast())") else { return nil }
    return whole.addingTimeInterval(part)
  }
}

/// Une panne de réseau ou un refus, en une phrase.
public func sentence(for error: any Error) -> String {
  switch error {
  case let refused as Refused: refused.message
  case is URLError: "Pas de réseau. Réessayez dans un moment."
  default: "Une erreur est survenue."
  }
}
