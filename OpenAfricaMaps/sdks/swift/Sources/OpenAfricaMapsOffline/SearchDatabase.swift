import Foundation
import OpenAfricaMaps

#if canImport(SQLite3)
  import SQLite3
#else
  import CSQLite
#endif

/// The SQLite file of a pack, opened for reading.
final class SearchDatabase {
  enum Value {
    case text(String?)
    case number(Double)
    case count(Int)
  }

  private let handle: OpaquePointer

  init(path: String) throws {
    var handle: OpaquePointer?
    let status = sqlite3_open_v2(path, &handle, SQLITE_OPEN_READONLY, nil)
    guard status == SQLITE_OK, let handle else {
      let error = OfflineError(.database, Self.message(handle))
      sqlite3_close_v2(handle)
      throw error
    }
    self.handle = handle
  }

  deinit {
    sqlite3_close_v2(handle)
  }

  /// Schema of the pack.
  func version() throws -> Int {
    var version = 0
    try rows("PRAGMA user_version", []) { version = Int(sqlite3_column_int64($0, 0)) }
    return version
  }

  func results(_ sql: String, _ values: [Value], from: LatLng?) throws -> [OfflineResult] {
    var results: [OfflineResult] = []
    var columns: [String: Int32] = [:]
    try rows(sql, values) { row in
      if columns.isEmpty {
        for i in 0..<sqlite3_column_count(row) {
          if let name = sqlite3_column_name(row, i) { columns[String(cString: name)] = i }
        }
      }
      func text(_ name: String) -> String? {
        guard let i = columns[name], let text = sqlite3_column_text(row, i) else { return nil }
        return String(cString: text)
      }
      func number(_ name: String) -> Double {
        columns[name].map { sqlite3_column_double(row, $0) } ?? 0
      }
      let position = LatLng(number("lat"), number("lng"))
      results.append(
        OfflineResult(
          id: text("source_id") ?? "",
          kind: OfflineResult.Kind(rawValue: text("kind") ?? ""),
          name: text("name") ?? "",
          category: text("category"),
          area: text("area"),
          countryCode: text("country"),
          address: text("address"),
          phone: text("phone"),
          openingHours: text("opening_hours"),
          position: position,
          distanceMeters: from.map { distanceMeters($0, position) }
        ))
    }
    return results
  }

  private func rows(_ sql: String, _ values: [Value], _ read: (OpaquePointer) -> Void) throws {
    var statement: OpaquePointer?
    guard sqlite3_prepare_v2(handle, sql, -1, &statement, nil) == SQLITE_OK, let statement else {
      throw OfflineError(.database, Self.message(handle))
    }
    defer { sqlite3_finalize(statement) }
    // SQLite copies the text: Swift frees its own right after the call.
    let copied = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
    for (i, value) in values.enumerated() {
      let index = Int32(i + 1)
      switch value {
      case .text(let text?): sqlite3_bind_text(statement, index, text, -1, copied)
      case .text(nil): sqlite3_bind_null(statement, index)
      case .number(let number): sqlite3_bind_double(statement, index, number)
      case .count(let count): sqlite3_bind_int64(statement, index, Int64(count))
      }
    }
    while true {
      switch sqlite3_step(statement) {
      case SQLITE_ROW: read(statement)
      case SQLITE_DONE: return
      default: throw OfflineError(.database, Self.message(handle))
      }
    }
  }

  private static func message(_ handle: OpaquePointer?) -> String {
    guard let handle, let text = sqlite3_errmsg(handle) else { return "SQLite is out of memory." }
    return String(cString: text)
  }
}
