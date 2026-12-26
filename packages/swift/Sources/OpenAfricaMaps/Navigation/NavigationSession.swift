import Foundation

/// Follows a vehicle along its route, announces the turns and asks for a new
/// route when the vehicle leaves it.
///
/// ```swift
/// let session = try NavigationSession(client: oam, destination: LatLng(12.65, -7.98))
/// let guide = Task {
///   for await event in session.events {
///     if case .announcement(let call) = event, let text = call.text { speak(text) }
///   }
/// }
/// try await session.start(LatLng(12.6392, -8.0028))
/// session.updatePosition(position, heading: heading, speed: speed)
/// ```
///
/// It has no timer: everything happens inside `updatePosition()` or when a route
/// request settles. Its methods can be called from any thread.
public final class NavigationSession: Sendable {
  /// Asks for a route between two consecutive stops.
  public typealias RouteLoader =
    @Sendable (_ from: LatLng, _ to: LatLng) async throws -> Route?

  private typealias Channel = AsyncStream<(epoch: Int, event: NavigationEvent)>

  private struct Inner {
    var engine: NavigationEngine
    var listeners: [Int: Channel.Continuation] = [:]
    var lastListener = 0
    /// Events sent to each listener, and reroutes not answered yet: the tests
    /// need them to know when everything has settled.
    var sentEvents = 0
    var openReroutes = 0
  }

  private let inner: Locked<Inner>
  private let load: RouteLoader

  /// Throws when a position is not one.
  ///
  /// - Parameters:
  ///   - waypoints: intermediate stops, in order. Each leg is a request of its
  ///     own.
  ///   - now: the clock, for tests and simulations.
  public convenience init(
    client: OamClient,
    destination: LatLng,
    waypoints: [LatLng] = [],
    options: NavigationOptions = NavigationOptions(),
    now: @escaping @Sendable () -> Date = { Date() }
  ) throws {
    try self.init(destination: destination, waypoints: waypoints, options: options, now: now) {
      from, to in
      try await client.navigation(
        from: from, to: to, mode: options.mode, lang: options.lang, avoid: options.avoid
      ).data.routes.first
    }
  }

  /// For routes that do not come straight from an `OamClient`.
  public init(
    destination: LatLng,
    waypoints: [LatLng] = [],
    options: NavigationOptions = NavigationOptions(),
    now: @escaping @Sendable () -> Date = { Date() },
    loader: @escaping RouteLoader
  ) throws {
    load = loader
    inner = Locked(
      Inner(
        engine: try NavigationEngine(stops: waypoints + [destination], options: options, now: now)))
  }

  deinit {
    for listener in inner.withLock({ Array($0.listeners.values) }) { listener.finish() }
  }

  /// What happens during the trip. Read it before `start()`: the first events
  /// come as soon as the route is ready. Each stream gets every event, nothing
  /// comes after `stop()`, and a new `start()` goes on in the same stream.
  public var events: AsyncStream<NavigationEvent> {
    let (stream, continuation) = Channel.makeStream()
    let id = inner.withLock { inner in
      inner.lastListener += 1
      inner.listeners[inner.lastListener] = continuation
      return inner.lastListener
    }
    continuation.onTermination = { [weak self] _ in
      self?.inner.withLock { _ = $0.listeners.removeValue(forKey: id) }
    }
    let source = Source(stream)
    return AsyncStream { [weak self] in
      while let (epoch, event) = await source.next() {
        // Sent before a `stop()` and not read yet: no longer true.
        if let self, epoch != self.inner.withLock({ $0.engine.epoch }) { continue }
        return event
      }
      return nil
    }
  }

  /// Current snapshot.
  public var state: NavigationState { inner.withLock { $0.engine.snapshot() } }

  /// Route being followed, up to the next stop.
  public var route: Route? { inner.withLock { $0.engine.route } }

  /// Routes still to drive, the current one first.
  public var routes: [Route] { inner.withLock { $0.engine.routes } }

  /// Fetches the routes and starts guidance.
  ///
  /// Pass `routes` (one per leg, from `client.navigation()`) to reuse routes the
  /// user has already seen. Throws when the request fails; the session is then
  /// idle again and `start()` can be retried.
  @discardableResult
  public func start(_ origin: LatLng, routes: [Route]? = nil) async throws -> NavigationState {
    let (epoch, stops) = try inner.withLock { inner in
      (try inner.engine.prepare(origin, plannedRoutes: routes?.count), inner.engine.stops)
    }
    let legs: [RouteLine]
    do {
      if let routes {
        legs = try routes.map(RouteLine.init)
      } else {
        legs = try await fetchLegs(from: origin, through: stops)
      }
    } catch {
      if inner.withLock({ $0.engine.fail(epoch: epoch) }) { throw error }
      return state
    }
    return perform { $0.begin(legs, epoch: epoch) }
  }

  /// Ends guidance. Pending route answers are ignored.
  public func stop() {
    inner.withLock { $0.engine.stop() }
  }

  /// Feeds one GPS fix. `heading` is in degrees clockwise from north and `speed`
  /// in m/s, as Core Location gives them (`course` and `speed`); both may be nil
  /// or negative.
  ///
  /// Never throws on bad input: an unusable fix is reported by an `.error` event
  /// and ignored. Does nothing unless a trip is running.
  @discardableResult
  public func updatePosition(
    _ position: LatLng, heading: Double? = nil, speed: Double? = nil
  ) -> NavigationState {
    perform { $0.update(position, heading: heading, speed: speed) }
  }

  /// Requests a new route now, ignoring the cooldown. Returns once the answer
  /// has been applied, ignored or reported; never throws because of the network.
  public func reroute() async {
    let requests = inner.withLock { inner in
      inner.engine.requestReroute()
      return deliver(&inner)
    }
    for request in requests { await answer(request) }
  }

  /// Gives up the next waypoint and heads for the following stop.
  @discardableResult
  public func skipWaypoint() -> NavigationState {
    perform { $0.skipWaypoint() }
  }

  /// For the tests, see `Inner`.
  var activity: (sentEvents: Int, openReroutes: Int) {
    inner.withLock { ($0.sentEvents, $0.openReroutes) }
  }

  // ── Around the engine ─────────────────────────────────────────────────────

  /// Changes the engine, then sends the events and the requests that follow.
  private func perform(_ change: (inout NavigationEngine) -> Void) -> NavigationState {
    let (state, requests) = inner.withLock { inner in
      change(&inner.engine)
      let requests = deliver(&inner)
      return (inner.engine.snapshot(), requests)
    }
    for request in requests {
      Task { await self.answer(request) }
    }
    return state
  }

  /// Under the lock, so that two threads cannot mix the order of the events.
  private func deliver(_ inner: inout Inner) -> [NavigationEngine.RerouteRequest] {
    let events = inner.engine.takeEvents()
    let epoch = inner.engine.epoch
    for event in events {
      for listener in inner.listeners.values { listener.yield((epoch, event)) }
    }
    let requests = inner.engine.takeRequests()
    inner.sentEvents += events.count
    inner.openReroutes += requests.count
    return requests
  }

  private func answer(_ request: NavigationEngine.RerouteRequest) async {
    let answer: Result<RouteLine, any Error>
    do {
      answer = .success(try await fetchLeg(from: request.origin, to: request.destination))
    } catch {
      answer = .failure(error)
    }
    _ = perform { $0.finishReroute(request, answer) }
    inner.withLock { $0.openReroutes -= 1 }
  }

  private func fetchLegs(from origin: LatLng, through stops: [LatLng]) async throws -> [RouteLine] {
    try await withThrowingTaskGroup(of: (Int, RouteLine).self) { group in
      for (i, stop) in stops.enumerated() {
        let from = i == 0 ? origin : stops[i - 1]
        group.addTask { (i, try await self.fetchLeg(from: from, to: stop)) }
      }
      var legs: [Int: RouteLine] = [:]
      for try await (i, leg) in group { legs[i] = leg }
      return stops.indices.compactMap { legs[$0] }
    }
  }

  private func fetchLeg(from: LatLng, to: LatLng) async throws -> RouteLine {
    guard let route = try await load(from, to) else {
      throw NavigationError(.invalidRoute, "The API returned no route.")
    }
    return try RouteLine(route)
  }

  /// The iterator of a stream, for a single reader.
  private final class Source: @unchecked Sendable {
    private var iterator: Channel.Iterator

    init(_ stream: Channel) {
      iterator = stream.makeAsyncIterator()
    }

    func next() async -> Channel.Element? { await iterator.next() }
  }
}
