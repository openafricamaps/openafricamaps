import Foundation
import OpenAfricaMaps
import Testing

@testable import OpenAfricaMapsOffline

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif
#if canImport(SQLite3)
  import SQLite3
#else
  import CSQLite
#endif
#if canImport(CryptoKit)
  import CryptoKit
#else
  import Crypto
#endif

private let bamako = LatLng(12.6392, -8.0028)

/// A server with one pack, and a folder removed at the end of the test.
private final class Fixture: OamTransport, OfflineDownloader {
  struct Answer: Sendable {
    var status = 200
    var pieces: [Data] = []
    /// Sent after the pieces.
    var error: URLError?
  }

  let folder: URL
  let map = Data((0..<50_000).map { UInt8($0 % 251) })
  let search: Data
  /// Replaces the answer for the map file.
  let mapAnswer = Locked<(@Sendable (URLRequest) -> Answer)?>(nil)
  let sent = Locked<[URLRequest]>([])

  init() throws {
    folder = FileManager.default.temporaryDirectory
      .appendingPathComponent("oam offline \(UUID().uuidString)", isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    search = try searchDatabase(in: folder)
  }

  deinit {
    try? FileManager.default.removeItem(at: folder)
  }

  var maps: OfflineMaps {
    OfflineMaps(
      client: OamClient(
        baseUrl: URL(string: "https://maps.test")!, apiKey: "secret", transport: self),
      directory: folder, downloader: self)
  }

  func pack(_ createdAt: String = "2026-01-01T00:00:00.000Z") throws -> OfflinePack {
    let json: OamJSON = [
      "id": "bamako", "name": "Bamako", "bbox": [-8.12, 12.52, -7.88, 12.72], "maxzoom": 14,
      "sizeBytes": .number(Double(map.count)), "sha256": .string(sha256(map)),
      "createdAt": .string(createdAt),
      "search": [
        "sizeBytes": .number(Double(search.count)), "sha256": .string(sha256(search)),
      ],
    ]
    return try json.decode()
  }

  private func answer(_ request: URLRequest) -> Answer {
    sent.withLock { $0.append(request) }
    let path = request.url?.path ?? ""
    if path.hasSuffix("/download") {
      return mapAnswer.withLock { $0 }?(request) ?? Answer(pieces: [map])
    }
    if path.hasSuffix("/search") { return Answer(pieces: [search]) }
    if path.contains("/fonts/") {
      return path.hasSuffix("/0-255.pbf") ? Answer(pieces: [Data([1])]) : Answer(status: 404)
    }
    if path.contains("/sprites/") { return Answer(pieces: [Data([2])]) }
    return Answer(pieces: [Data(style.utf8)])
  }

  private func response(_ request: URLRequest, _ status: Int) -> HTTPURLResponse {
    HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!
  }

  func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
    let answer = answer(request)
    return (answer.pieces.reduce(Data(), +), response(request, answer.status))
  }

  func download(
    _ request: URLRequest,
    onResponse: @escaping @Sendable (HTTPURLResponse) throws -> Void,
    onData: @escaping @Sendable (Data) throws -> Void
  ) async throws {
    let answer = answer(request)
    try onResponse(response(request, answer.status))
    for piece in answer.pieces { try onData(piece) }
    if let error = answer.error { throw error }
  }
}

struct OfflineTests {
  private let server: Fixture

  init() throws {
    server = try Fixture()
  }

  @Test func givesAStyleThatReadsNothingFromTheNetwork() async throws {
    let steps = Locked<[Double]>([])
    let area = try await server.maps.download(server.pack()) { done in
      steps.withLock { $0.append(done) }
    }
    #expect(steps.withLock { $0.last } == 1)
    #expect(steps.withLock { $0 == $0.sorted() })

    let text = try area.style()
    #expect(!text.contains("http"))
    #expect(!text.contains("secret"))
    let style = try JSONDecoder().decode(OamJSON.self, from: Data(text.utf8))
    #expect(style["layers"].array?.map { $0["id"] } == ["background", "roads"])
    #expect(style["sources"].object?.keys.sorted() == ["basemap"])
    let source = style["sources"]["basemap"]
    // The folder of the test holds spaces.
    #expect(source["url"].string?.hasPrefix("pmtiles://file:///") == true)
    #expect(source["url"].string?.contains("oam%20offline%20") == true)
    #expect(source["url"].string?.hasSuffix("/packs/bamako/map.pmtiles") == true)
    #expect(source["maxzoom"] == 14)
    #expect(source["tiles"].isNull)
    #expect(style["glyphs"].string?.hasSuffix("/fonts/{fontstack}/{range}.pbf") == true)
    #expect(style["sprite"].string?.hasSuffix("/packs/bamako/sprite-light") == true)

    let fonts = server.folder.appendingPathComponent("openafricamaps/fonts/Noto Sans Medium")
    #expect(try Data(contentsOf: fonts.appendingPathComponent("0-255.pbf")).count == 1)
    #expect(try Data(contentsOf: fonts.appendingPathComponent("1536-1791.pbf")).isEmpty)
    let error = #expect(throws: OfflineError.self) { try area.style(.black) }
    #expect(error?.code == .missing)
  }

  @Test func findsWhatIsInstalledAndSharesTheLetters() async throws {
    let maps = server.maps
    _ = try await maps.download(server.pack())
    #expect(maps.installed().map(\.pack) == [try server.pack()])
    server.sent.withLock { $0 = [] }
    let newer = try server.pack("2026-02-01T00:00:00.000Z")
    #expect(maps.installed()[0].isOlder(than: newer))
    _ = try await maps.download(newer)
    #expect(server.sent.withLock { $0.allSatisfy { !$0.url!.path.contains("fonts") } })
    #expect(!maps.installed()[0].isOlder(than: newer))
    #expect(maps.installed()[0].contains(bamako))
    try maps.delete("bamako")
    #expect(maps.installed().isEmpty)
  }

  @Test func goesOnAfterACut() async throws {
    let map = server.map
    server.mapAnswer.withLock {
      $0 = { _ in
        Fixture.Answer(pieces: [map.prefix(20_000)], error: URLError(.networkConnectionLost))
      }
    }
    await #expect(throws: URLError.self) { try await server.maps.download(server.pack()) }
    #expect(server.maps.installed().isEmpty)

    server.mapAnswer.withLock {
      $0 = { _ in Fixture.Answer(status: 206, pieces: [map.dropFirst(20_000)]) }
    }
    server.sent.withLock { $0 = [] }
    _ = try await server.maps.download(server.pack())
    #expect(server.sent.withLock { $0[0].value(forHTTPHeaderField: "Range") } == "bytes=20000-")
    #expect(server.maps.installed().count == 1)
  }

  @Test func startsAgainWhenTheServerIgnoresTheRange() async throws {
    let map = server.map
    server.mapAnswer.withLock {
      $0 = { _ in
        Fixture.Answer(pieces: [map.prefix(20_000)], error: URLError(.networkConnectionLost))
      }
    }
    await #expect(throws: URLError.self) { try await server.maps.download(server.pack()) }
    server.mapAnswer.withLock { $0 = nil }
    _ = try await server.maps.download(server.pack())
    #expect(server.maps.installed().count == 1)
  }

  @Test func acceptsAFileThatWasAlreadyComplete() async throws {
    let map = server.map
    // Everything came, but the connection was cut before the end.
    server.mapAnswer.withLock {
      $0 = { _ in Fixture.Answer(pieces: [map], error: URLError(.networkConnectionLost)) }
    }
    await #expect(throws: URLError.self) { try await server.maps.download(server.pack()) }
    server.mapAnswer.withLock {
      $0 = { _ in Fixture.Answer(status: 416, pieces: [Data("{}".utf8)]) }
    }
    _ = try await server.maps.download(server.pack())
    #expect(server.maps.installed().count == 1)
  }

  @Test func refusesAFileThatIsNotTheOneAnnounced() async throws {
    _ = try await server.maps.download(server.pack())
    server.mapAnswer.withLock { $0 = { _ in Fixture.Answer(pieces: [Data([1, 2, 3])]) } }
    let error = await #expect(throws: OfflineError.self) {
      try await server.maps.download(server.pack("2026-02-01T00:00:00.000Z"))
    }
    #expect(error?.code == .damaged)
    // The version already there still works.
    #expect(try server.maps.installed()[0].search("gabriel").count == 1)
  }

  @Test func neverShowsTheKeyInAnError() async throws {
    server.mapAnswer.withLock { $0 = { _ in Fixture.Answer(status: 403) } }
    let error = try #require(
      await #expect(throws: OfflineError.self) { try await server.maps.download(server.pack()) })
    #expect(error.code == .refused)
    #expect(error.message.contains("403"))
    #expect(!error.message.contains("secret"))
  }

  @Test func stopsWhenTheTaskIsCancelled() async throws {
    let server = server
    let task = Task {
      while !Task.isCancelled { await Task.yield() }
      return try await server.maps.download(server.pack())
    }
    task.cancel()
    await #expect(throws: CancellationError.self) { try await task.value }
    #expect(server.maps.installed().isEmpty)
    // And the pack is not left busy.
    _ = try await server.maps.download(server.pack())
  }

  @Test func downloadsAPackOnceAtATime() async throws {
    let maps = server.maps
    let second = Locked<OfflineError?>(nil)
    let pack = try server.pack()
    _ = try await maps.download(pack) { _ in
      guard second.withLock({ $0 == nil }) else { return }
      let done = DispatchSemaphore(value: 0)
      Task {
        do {
          _ = try await maps.download(pack)
        } catch {
          second.withLock { $0 = error as? OfflineError }
        }
        done.signal()
      }
      done.wait()
    }
    #expect(second.withLock { $0?.code } == .busy)
  }

  @Test func searchesByNameAndAroundAPoint() async throws {
    let area = try await server.maps.download(server.pack())
    let hospital = try area.search("HOPITAL gab", near: bamako)
    #expect(hospital.map(\.name) == ["Hôpital Gabriel Touré"])
    #expect(hospital[0].kind == .place)
    #expect(hospital[0].area == "Commune III")
    #expect(try area.search("rue 14").count == 1, "one line per street, not per piece")
    #expect(try area.search("rue 14")[0].distanceMeters == nil)
    #expect(try area.search("\" - ").isEmpty)
    #expect(try area.search("a\"b").isEmpty)
    #expect(try area.nearby(bamako, category: "pharmacie").map(\.id) == ["near", "far"])
    #expect(try area.nearby(bamako).count == 3)
    let close = try area.nearby(bamako, category: "pharmacie", radiusMeters: 500)
    #expect(close.count == 1)
    #expect(abs((close[0].distanceMeters ?? 0) - 111) < 2)
    #expect(try area.suggest("gabriel", near: nil)[0].label == "Hôpital Gabriel Touré, Commune III")
    area.close()
    #expect(try area.search("gabriel").count == 1, "opens again")
  }

  @Test func answersTheSearchFieldWithoutANetwork() async throws {
    let area = try await server.maps.download(server.pack())
    let client = OamClient(baseUrl: URL(string: "https://maps.test")!, transport: NoNetwork())
    var suggester = OamSuggester(client: client)
    suggester.debounce = 0
    suggester.fallback = area.suggest
    #expect(
      try await suggester.suggestions(for: "hôpital").map(\.name) == ["Hôpital Gabriel Touré"])
  }

  @Test func staysInItsFolder() async throws {
    var json =
      try JSONDecoder().decode(OamJSON.self, from: JSONEncoder().encode(server.pack()))
      .object ?? [:]
    json["id"] = "../../evil"
    json["createdAt"] = "2026-01-01T00:00:00.000Z"
    _ = try await server.maps.download(OamJSON.object(json).decode(OfflinePack.self))
    #expect(server.maps.installed().count == 1)
    let names = try FileManager.default.contentsOfDirectory(atPath: server.folder.path)
    #expect(names.sorted() == ["openafricamaps"])
  }
}

private struct NoNetwork: OamTransport {
  func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
    throw URLError(.notConnectedToInternet)
  }
}

private func sha256(_ data: Data) -> String {
  SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
}

private let style = """
  {"version":8,
   "glyphs":"https://maps.test/static/maps/fonts/{fontstack}/{range}.pbf",
   "sprite":"https://maps.test/static/maps/sprites/protomaps/light",
   "metadata":{"openafricamaps:theme":"light"},
   "sources":{
     "basemap":{"type":"vector","maxzoom":15,
       "tiles":["https://maps.test/v1/maps/tiles/basemap/{z}/{x}/{y}.pbf?key=secret"]},
     "oam":{"type":"vector",
       "tiles":["https://maps.test/v1/maps/tiles/admin/{z}/{x}/{y}.pbf?key=secret"]}},
   "layers":[
     {"id":"background","type":"background"},
     {"id":"roads","type":"symbol","source":"basemap","layout":{"text-font":
       ["case",true,["literal",["Noto Sans Medium"]],["literal",["Noto Sans Regular"]]]}},
     {"id":"admin-area","type":"line","source":"oam"}]}
  """

/// The tables written by `oam offline-pack`, with a few entries.
private func searchDatabase(in folder: URL) throws -> Data {
  let file = folder.appendingPathComponent("source.sqlite")
  var database: OpaquePointer?
  try #require(sqlite3_open(file.path, &database) == SQLITE_OK)
  func add(_ kind: String, _ id: String, _ name: String, _ category: String, _ lat: Double)
    -> String
  {
    "('\(kind)', 1, '\(id)', '\(name)', '\(category)', 'Commune III', 'ML', \(lat), -8.0028)"
  }
  let entries = [
    add("place", "n1", "Hôpital Gabriel Touré", "hopital", 12.65),
    add("place", "near", "Pharmacie A", "pharmacie", 12.6402),
    add("place", "far", "Pharmacie B", "pharmacie", 12.6502),
    add("street", "w1", "Rue 14", "residential", 12.64),
    add("street", "w2", "Rue 14", "residential", 12.641),
  ].joined(separator: ",")
  let status = sqlite3_exec(
    database,
    """
    CREATE TABLE entries (
      id INTEGER PRIMARY KEY, kind TEXT, importance INTEGER, source_id TEXT,
      name TEXT, aliases TEXT, search_extra TEXT, category TEXT, osm_tag TEXT,
      area TEXT, country TEXT, address TEXT, phone TEXT, opening_hours TEXT,
      lat REAL, lng REAL);
    CREATE VIRTUAL TABLE entries_fts USING fts5(name, aliases, search_extra,
      content='entries', content_rowid='id', tokenize="unicode61 remove_diacritics 2");
    CREATE VIRTUAL TABLE entries_rtree USING rtree(id, min_lng, max_lng, min_lat, max_lat);
    PRAGMA user_version = 1;
    INSERT INTO entries (kind, importance, source_id, name, category, area, country, lat, lng)
      VALUES \(entries);
    INSERT INTO entries_fts(entries_fts) VALUES('rebuild');
    INSERT INTO entries_rtree SELECT id, lng, lng, lat, lat FROM entries;
    """, nil, nil, nil)
  try #require(status == SQLITE_OK, "\(String(cString: sqlite3_errmsg(database)))")
  sqlite3_close(database)
  defer { try? FileManager.default.removeItem(at: file) }
  return try Data(contentsOf: file)
}
