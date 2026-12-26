import Foundation
import OpenAfricaMaps
import Testing

@testable import OpenAfricaMapsOffline

private let address = ProcessInfo.processInfo.environment["OAM_URL"] ?? ""

/// Downloads the first pack of a running service, see `LiveTests`.
@Suite(.enabled(if: !address.isEmpty, "OAM_URL is not set"))
struct LiveOfflineTests {
  @Test func downloadsAPackInTwoTimes() async throws {
    let oam = OamClient(baseUrl: URL(string: address)!)
    guard let pack = try await oam.offlinePacks().data.first else { return }
    let folder = FileManager.default.temporaryDirectory
      .appendingPathComponent("oam-live-\(UUID().uuidString)", isDirectory: true)
    defer { try? FileManager.default.removeItem(at: folder) }

    // Stopped at the first piece, then again from there.
    let maps = OfflineMaps(client: oam, directory: folder)
    let task = Locked<Task<OfflineArea, any Error>?>(nil)
    task.withLock { known in
      known = Task {
        try await maps.download(pack, lang: "fr") { _ in task.withLock { $0?.cancel() } }
      }
    }
    let first = try #require(task.withLock { $0 })
    await #expect(throws: (any Error).self) { try await first.value }
    #expect(maps.installed().isEmpty)
    let steps = Locked<[Double]>([])
    let area = try await maps.download(pack, lang: "fr") { done in
      steps.withLock { $0.append(done) }
    }
    #expect(steps.withLock { $0.last } == 1)

    // Only the links to the licences stay online.
    var style =
      try JSONDecoder().decode(OamJSON.self, from: Data(area.style(.dark).utf8)).object ?? [:]
    style["metadata"] = nil
    #expect(try !String(decoding: OamJSON.object(style).data(), as: UTF8.self).contains(address))

    let bamako = LatLng(12.6392, -8.0028)
    let start = Date()
    #expect(try area.search("pharmacie", near: bamako).count == 20)
    #expect(try !area.nearby(bamako, category: "pharmacie").isEmpty)
    #expect(Date().timeIntervalSince(start) < 1)
  }
}
