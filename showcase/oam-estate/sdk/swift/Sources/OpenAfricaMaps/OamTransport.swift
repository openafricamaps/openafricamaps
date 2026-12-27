import Foundation

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

/// Sends the requests of an `OamClient`. Replace it to test your app without a
/// network, or to go through your own HTTP stack.
public protocol OamTransport: Sendable {
  func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse)
}

/// Sends the requests with `URLSession`.
public struct URLSessionTransport: OamTransport {
  private let session: URLSession

  public init(session: URLSession = .shared) {
    self.session = session
  }

  public func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
    let (data, response) = try await session.data(for: request)
    guard let response = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
    return (data, response)
  }
}

/// Runs `work`, or throws `URLError.timedOut` once `seconds` have passed.
package func withTimeout<Result: Sendable>(
  _ seconds: TimeInterval,
  _ work: @escaping @Sendable () async throws -> Result
) async throws -> Result {
  try await withThrowingTaskGroup(of: Result.self) { group in
    group.addTask(operation: work)
    group.addTask {
      try await pause(seconds)
      throw URLError(.timedOut)
    }
    defer { group.cancelAll() }
    guard let result = try await group.next() else { throw CancellationError() }
    return result
  }
}

/// `Task.sleep(for:)` needs iOS 16.
package func pause(_ seconds: TimeInterval) async throws {
  try await Task.sleep(nanoseconds: UInt64(min(max(seconds, 0), 1_000_000) * 1_000_000_000))
}
