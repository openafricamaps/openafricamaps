import Foundation
import OpenAfricaMaps

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

/// Receives large files piece by piece. Replace it in the tests of your app.
public protocol OfflineDownloader: Sendable {
  /// Calls `onResponse` once, then `onData` for each piece, in order. Stops with
  /// the error that one of them throws.
  func download(
    _ request: URLRequest,
    onResponse: @escaping @Sendable (HTTPURLResponse) throws -> Void,
    onData: @escaping @Sendable (Data) throws -> Void
  ) async throws
}

/// Downloads with `URLSession`, while the app runs. The transfer stops when the
/// system suspends the app, and goes on at the next `download()`.
public struct URLSessionDownloader: OfflineDownloader {
  private let configuration: @Sendable () -> URLSessionConfiguration

  public init(
    configuration: @escaping @Sendable () -> URLSessionConfiguration = { .ephemeral }
  ) {
    self.configuration = configuration
  }

  public func download(
    _ request: URLRequest,
    onResponse: @escaping @Sendable (HTTPURLResponse) throws -> Void,
    onData: @escaping @Sendable (Data) throws -> Void
  ) async throws {
    let receiver = Receiver(onResponse: onResponse, onData: onData)
    let session = URLSession(
      configuration: configuration(), delegate: receiver, delegateQueue: nil)
    // The session keeps its delegate until then.
    defer { session.finishTasksAndInvalidate() }
    let task = session.dataTask(with: request)
    try await withTaskCancellationHandler {
      try await withCheckedThrowingContinuation { continuation in
        receiver.start(continuation)
        task.resume()
      }
    } onCancel: {
      task.cancel()
    }
  }

  /// Called on the queue of the session, one piece at a time.
  private final class Receiver: NSObject, URLSessionDataDelegate, @unchecked Sendable {
    private struct State {
      var continuation: CheckedContinuation<Void, any Error>?
      var failure: (any Error)?
    }

    private let state = Locked(State())
    private let onResponse: @Sendable (HTTPURLResponse) throws -> Void
    private let onData: @Sendable (Data) throws -> Void

    init(
      onResponse: @escaping @Sendable (HTTPURLResponse) throws -> Void,
      onData: @escaping @Sendable (Data) throws -> Void
    ) {
      self.onResponse = onResponse
      self.onData = onData
    }

    func start(_ continuation: CheckedContinuation<Void, any Error>) {
      state.withLock { $0.continuation = continuation }
    }

    func urlSession(
      _ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
      completionHandler: @escaping @Sendable (URLSession.ResponseDisposition) -> Void
    ) {
      do {
        guard let response = response as? HTTPURLResponse else {
          throw URLError(.badServerResponse)
        }
        try onResponse(response)
        completionHandler(.allow)
      } catch {
        fail(error, dataTask)
        completionHandler(.cancel)
      }
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
      guard state.withLock({ $0.failure == nil }) else { return }
      do {
        try onData(data)
      } catch {
        fail(error, dataTask)
      }
    }

    func urlSession(
      _ session: URLSession, task: URLSessionTask, didCompleteWithError error: (any Error)?
    ) {
      let (continuation, failure) = state.withLock { state in
        defer { state.continuation = nil }
        return (state.continuation, state.failure ?? error)
      }
      if let failure {
        continuation?.resume(throwing: failure)
      } else {
        continuation?.resume()
      }
    }

    private func fail(_ error: any Error, _ task: URLSessionTask) {
      state.withLock { $0.failure = $0.failure ?? error }
      task.cancel()
    }
  }
}
