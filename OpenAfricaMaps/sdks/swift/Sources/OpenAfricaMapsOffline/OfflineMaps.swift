import Foundation
import OpenAfricaMaps

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif
#if canImport(CryptoKit)
  import CryptoKit
#else
  import Crypto
#endif

/// Downloads offline packs and finds the ones already on the device.
///
/// ```swift
/// let maps = OfflineMaps(client: oam, directory: .applicationSupportDirectory)
/// let pack = try await oam.offlinePacks().data[0]
/// let area = try await maps.download(pack, lang: "fr") { done in show(done) }
/// OamMap(client: oam, center: area.pack.bbox.center, style: try area.style())
/// try area.search("pharmacie", near: position)
/// ```
public final class OfflineMaps: Sendable {
  public let client: OamClient
  private let root: URL
  private let downloader: any OfflineDownloader
  private let running = Locked<Set<String>>([])

  /// Everything goes to `openafricamaps/` in `directory`, which must not be a
  /// folder that the system empties.
  public init(
    client: OamClient, directory: URL, downloader: any OfflineDownloader = URLSessionDownloader()
  ) {
    self.client = client
    root = directory.appendingPathComponent("openafricamaps", isDirectory: true)
    self.downloader = downloader
  }

  private var files: FileManager { .default }
  private var fonts: URL { root.appendingPathComponent("fonts", isDirectory: true) }
  private var packs: URL { root.appendingPathComponent("packs", isDirectory: true) }

  private func work(_ id: String) -> URL {
    root.appendingPathComponent("downloads", isDirectory: true)
      .appendingPathComponent(folderName(id), isDirectory: true)
  }

  private func home(_ id: String) -> URL {
    packs.appendingPathComponent(folderName(id), isDirectory: true)
  }

  /// Downloads `pack`, or replaces the version on the device. The previous
  /// version keeps working until the new one is complete.
  ///
  /// Cancel the task to stop. What was received is kept, after a cut too:
  /// calling `download()` again goes on from there.
  ///
  /// The first download also brings the letters of the map, about 3 MB, which
  /// the other packs share.
  ///
  /// - Parameters:
  ///   - lang: language of the names on the map.
  ///   - onProgress: from 0 to 1, on any thread.
  public func download(
    _ pack: OfflinePack,
    themes: [OamMapTheme] = [.light, .dark],
    lang: String? = nil,
    onProgress: (@Sendable (Double) -> Void)? = nil
  ) async throws -> OfflineArea {
    guard running.withLock({ $0.insert(pack.id).inserted }) else {
      throw OfflineError(.busy, "\"\(pack.id)\" is already being downloaded.")
    }
    defer { running.withLock { _ = $0.remove(pack.id) } }

    let work = work(pack.id)
    try files.createDirectory(at: work, withIntermediateDirectories: true)
    keepOutOfBackups()
    let total = Double(max(1, pack.sizeBytes + (pack.search?.sizeBytes ?? 0)))
    let progress: @Sendable (Int) -> Void = { bytes in
      onProgress?(min(1, Double(bytes) / total))
    }

    let map = try await file(
      client.offlinePackDownloadUrl(pack.id),
      to: work.appendingPathComponent("\(pack.sha256).pmtiles"), sha256: pack.sha256,
      onBytes: progress)
    var search: URL?
    if let known = pack.search {
      search = try await file(
        client.offlinePackSearchUrl(pack.id),
        to: work.appendingPathComponent("\(known.sha256).sqlite"), sha256: known.sha256,
        onBytes: { progress(pack.sizeBytes + $0) })
    }

    let ready = work.appendingPathComponent("ready", isDirectory: true)
    if files.fileExists(atPath: ready.path) { try files.removeItem(at: ready) }
    try files.createDirectory(at: ready, withIntermediateDirectories: true)
    for theme in themes { try await saveStyle(theme, lang: lang, in: ready) }
    try Task.checkCancellation()

    try files.moveItem(at: map, to: ready.appendingPathComponent("map.pmtiles"))
    if let search {
      try files.moveItem(at: search, to: ready.appendingPathComponent("search.sqlite"))
    }
    try OamCoding.encoder().encode(pack).write(to: ready.appendingPathComponent("pack.json"))

    let home = home(pack.id)
    try files.createDirectory(at: packs, withIntermediateDirectories: true)
    if files.fileExists(atPath: home.path) { try files.removeItem(at: home) }
    try files.moveItem(at: ready, to: home)
    try files.removeItem(at: work)
    return OfflineArea(pack: pack, folder: home, fonts: fonts)
  }

  /// Areas ready to use on this device.
  public func installed() -> [OfflineArea] {
    let folders =
      (try? files.contentsOfDirectory(at: packs, includingPropertiesForKeys: nil)) ?? []
    return folders.sorted { $0.path < $1.path }.compactMap { folder in
      guard let data = try? Data(contentsOf: folder.appendingPathComponent("pack.json")),
        let pack = try? OamCoding.decoder().decode(OfflinePack.self, from: data)
      else { return nil }
      return OfflineArea(pack: pack, folder: home(pack.id), fonts: fonts)
    }
  }

  /// Call `close()` on the area first if it was searched.
  public func delete(_ id: String) throws {
    for folder in [home(id), work(id)] where files.fileExists(atPath: folder.path) {
      try files.removeItem(at: folder)
    }
  }

  // ── Files ─────────────────────────────────────────────────────────────────

  /// Goes on from what an earlier attempt left, then checks the fingerprint.
  private func file(
    _ url: URL, to path: URL, sha256: String, onBytes: @escaping @Sendable (Int) -> Void
  ) async throws -> URL {
    for _ in 0..<2 {
      if !files.fileExists(atPath: path.path) { try Data().write(to: path) }
      let output = try FileHandle(forWritingTo: path)
      let sink = Locked(Sink(file: output, received: Int(try output.seekToEnd())))
      defer { try? output.close() }

      var request = URLRequest(url: url)
      request.timeoutInterval = client.timeout
      let received = sink.withLock { $0.received }
      if received > 0 { request.setValue("bytes=\(received)-", forHTTPHeaderField: "Range") }

      try await downloader.download(request) { response in
        // Everything is already there: only the fingerprint is left to check.
        if response.statusCode == 416 && received > 0 { return }
        try expectOk(response, url)
        if response.statusCode != 206 {
          try sink.withLock { sink in
            try sink.file.truncate(atOffset: 0)
            sink.received = 0
          }
        }
        sink.withLock { $0.accepts = true }
      } onData: { data in
        guard sink.withLock({ $0.accepts }) else { return }
        let bytes = try sink.withLock { sink in
          try sink.file.write(contentsOf: data)
          sink.received += data.count
          return sink.received
        }
        onBytes(bytes)
      }
      try Task.checkCancellation()

      if try fingerprint(of: path) == sha256.lowercased() { return path }
      // Damaged, or the pack was rebuilt meanwhile: once more from the start.
      try files.removeItem(at: path)
    }
    throw OfflineError(
      .damaged,
      "The file received is not the one announced. Read the list of packs again.")
  }

  private func fingerprint(of path: URL) throws -> String {
    let input = try FileHandle(forReadingFrom: path)
    defer { try? input.close() }
    var hash = SHA256()
    while let chunk = try input.read(upToCount: 1 << 20), !chunk.isEmpty {
      hash.update(data: chunk)
    }
    return hash.finalize().map { String(format: "%02x", $0) }.joined()
  }

  private func saveStyle(_ theme: OamMapTheme, lang: String?, in folder: URL) async throws {
    let data = try await bytes(client.styleUrl(theme.rawValue, lang: lang))
    let style = try JSONDecoder().decode(OamJSON.self, from: data)
    try data.write(to: folder.appendingPathComponent("style-\(theme.rawValue).json"))
    if let sprite = style["sprite"].string {
      for end in [".json", ".png", "@2x.json", "@2x.png"] {
        try await bytes(link("\(sprite)\(end)"))
          .write(to: folder.appendingPathComponent("sprite-\(theme.rawValue)\(end)"))
      }
    }
    if let glyphs = style["glyphs"].string { try await saveLetters(glyphs, fontNames(in: style)) }
  }

  /// The map engine leaves out names when it cannot read one of these files, so a
  /// range the server does not have becomes an empty file.
  private func saveLetters(_ template: String, _ names: Set<String>) async throws {
    var missing: [(name: String, range: String)] = []
    for name in names.sorted() {
      let folder = fonts.appendingPathComponent(name, isDirectory: true)
      try files.createDirectory(at: folder, withIntermediateDirectories: true)
      for range in letterRanges
      where !files.fileExists(atPath: folder.appendingPathComponent("\(range).pbf").path) {
        missing.append((name, range))
      }
    }
    let together = 6
    for start in stride(from: 0, to: missing.count, by: together) {
      try await withThrowingTaskGroup(of: Void.self) { group in
        for (name, range) in missing[start..<min(start + together, missing.count)] {
          group.addTask {
            let font = name.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? name
            let address = template.replacingOccurrences(of: "{fontstack}", with: font)
              .replacingOccurrences(of: "{range}", with: range)
            let data = try await self.bytes(link(address), orEmpty: true)
            // Written aside, then renamed: a cut must not leave half a file.
            try data.write(
              to: self.fonts.appendingPathComponent(name).appendingPathComponent("\(range).pbf"),
              options: .atomic)
          }
        }
        try await group.waitForAll()
      }
    }
  }

  private func bytes(_ url: URL, orEmpty: Bool = false) async throws -> Data {
    var request = URLRequest(url: url)
    request.timeoutInterval = client.timeout
    let (data, response) = try await withTimeout(client.timeout) { [request, client] in
      try await client.transport.send(request)
    }
    if orEmpty && response.statusCode == 404 { return Data() }
    try expectOk(response, url)
    return data
  }

  /// A pack can be downloaded again: Apple asks to leave such files out of the
  /// backups.
  private func keepOutOfBackups() {
    #if canImport(Darwin)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      var folder = root
      try? folder.setResourceValues(values)
    #endif
  }
}

private struct Sink {
  let file: FileHandle
  var received: Int
  /// Whether the body of the answer belongs to the file.
  var accepts = false
}

private func expectOk(_ response: HTTPURLResponse, _ url: URL) throws {
  if (200..<300).contains(response.statusCode) { return }
  // Without the query, which holds the API key.
  throw OfflineError(.refused, "HTTP \(response.statusCode) for \(url.path)")
}

private func link(_ address: String) throws -> URL {
  guard let url = URL(string: address) else {
    throw OfflineError(.refused, "The style of the map holds an unusable address.")
  }
  return url
}

/// Ids come from the server: a "/" must not lead to another folder.
private func folderName(_ id: String) -> String {
  id.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(["-", "_"])) ?? "pack"
}

/// Font names used by the layers of a style; `text-font` may be an expression.
private func fontNames(in style: OamJSON) -> Set<String> {
  var names: Set<String> = []
  func read(_ value: OamJSON) {
    if let text = value.string, text.hasPrefix("Noto Sans") { names.insert(text) }
    value.array?.forEach(read)
  }
  for layer in style["layers"].array ?? [] { read(layer["layout"]["text-font"]) }
  return names
}

/// Blocks of 256 letters of the scripts written in Africa, as served in
/// `assets/maps/fonts`: Latin, Arabic, Ethiopic, N'Ko, Vai, Tifinagh…
private let letterRanges = [
  "0-255", "256-511", "512-767", "768-1023", "1536-1791", "1792-2047", "2048-2303", "4608-4863",
  "4864-5119", "7680-7935", "8192-8447", "8448-8703", "11264-11519", "11520-11775", "42240-42495",
  "42496-42751", "42752-43007", "43776-44031", "64256-64511", "64512-64767", "64768-65023",
  "65024-65279",
]
