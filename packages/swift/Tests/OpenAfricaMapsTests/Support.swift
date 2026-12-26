import Foundation

@testable import OpenAfricaMaps

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

/// `packages/` of the repository: some tests compare with the other SDKs.
let packages = URL(fileURLWithPath: #filePath)
  .deletingLastPathComponent().deletingLastPathComponent()
  .deletingLastPathComponent().deletingLastPathComponent()

struct FakeAnswer: Sendable {
  var status = 200
  var headers: [String: String] = [:]
  var body = Data()
  var error: URLError?

  static func json(
    _ text: String, status: Int = 200, headers: [String: String] = [:]
  ) -> FakeAnswer {
    FakeAnswer(status: status, headers: headers, body: Data(text.utf8))
  }

  static func data(_ text: String) -> FakeAnswer { json("{\"data\":\(text)}") }
}

/// Answers in order, the last answer again and again, and keeps the requests.
final class FakeServer: OamTransport {
  private let answers: [FakeAnswer]
  private let sent = Locked<[URLRequest]>([])
  private let waits = Locked<[TimeInterval]>([])

  init(_ answers: [FakeAnswer]) {
    self.answers = answers
  }

  var requests: [URLRequest] { sent.withLock { $0 } }
  /// Seconds the client waited before each new attempt.
  var pauses: [TimeInterval] { waits.withLock { $0 } }

  func client(
    baseUrl: String = "https://maps.test", apiKey: String? = nil, timeout: TimeInterval = 15,
    maxRetries: Int = 2
  ) -> OamClient {
    var client = OamClient(
      baseUrl: URL(string: baseUrl)!, apiKey: apiKey, timeout: timeout, maxRetries: maxRetries,
      transport: self)
    client.wait = { [waits] seconds in waits.withLock { $0.append(seconds) } }
    return client
  }

  func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
    let number = sent.withLock { sent in
      sent.append(request)
      return sent.count - 1
    }
    let answer = answers[min(number, answers.count - 1)]
    if let error = answer.error { throw error }
    let response = HTTPURLResponse(
      url: request.url!, statusCode: answer.status, httpVersion: "HTTP/1.1",
      headerFields: answer.headers)!
    return (answer.body, response)
  }
}

/// Never answers.
struct SilentTransport: OamTransport {
  func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
    try await pause(3600)
    throw URLError(.unknown)
  }
}

/// Route requests that the test answers itself, in the order it wants.
final class RouteRequests: Sendable {
  private struct Request {
    let to: LatLng
    var isStart = false
    var continuation: CheckedContinuation<Route?, any Error>?
  }

  private let requests = Locked<[Int: Request]>([:])

  var count: Int { requests.withLock { $0.count } }

  func pending(ofStart isStart: Bool) -> Int {
    requests.withLock { requests in
      requests.values.filter { $0.isStart == isStart && $0.continuation != nil }.count
    }
  }

  func load(_ from: LatLng, _ to: LatLng) async throws -> Route? {
    // A leg is found by its stop: its number changes in `groupStart`.
    let isOver = Locked(false)
    return try await withTaskCancellationHandler {
      try await withCheckedThrowingContinuation { continuation in
        requests.withLock { requests in
          if isOver.withLock({ $0 }) { return continuation.resume(throwing: CancellationError()) }
          requests[requests.count] = Request(to: to, continuation: continuation)
        }
      }
    } onCancel: {
      isOver.withLock { $0 = true }
      let continuation = requests.withLock { requests -> CheckedContinuation<Route?, any Error>? in
        guard let id = requests.first(where: { $0.value.isStart && $0.value.to == to })?.key else {
          return nil
        }
        defer { requests[id]?.continuation = nil }
        return requests[id]?.continuation
      }
      continuation?.resume(throwing: CancellationError())
    }
  }

  func groupStart(from first: Int, stops: [LatLng]) {
    requests.withLock { requests in
      let legs = (first..<max(first, requests.count)).compactMap { requests[$0] }
      for (i, leg) in legs.sorted(by: { order($0, stops) < order($1, stops) }).enumerated() {
        requests[first + i] = leg
        requests[first + i]?.isStart = true
      }
    }
  }

  private func order(_ request: Request, _ stops: [LatLng]) -> Int {
    stops.firstIndex(of: request.to) ?? 0
  }

  func answer(_ id: Int, _ answer: Result<Route?, any Error>) {
    let continuation = requests.withLock { requests in
      defer { requests[id]?.continuation = nil }
      return requests[id]?.continuation
    }
    continuation?.resume(with: answer)
  }

  /// Every request must be answered before the end of a test.
  func failAll() {
    for id in 0..<count { answer(id, .failure(CancellationError())) }
  }
}

struct TooLong: Error, CustomStringConvertible {
  let description: String
}

/// Lets the other tasks work until `condition` is true.
func until(_ what: String, _ condition: @Sendable () -> Bool) async throws {
  let end = Date().addingTimeInterval(20)
  var turns = 0
  while !condition() {
    turns += 1
    if turns < 200 { await Task.yield() } else { try await pause(0.001) }
    if Date() > end { throw TooLong(description: "Still waiting: \(what)") }
  }
}
