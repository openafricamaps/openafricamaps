import Foundation
import Testing

@testable import OpenAfricaMaps

/// What the recorded drives do not show: streams, threads and errors.
struct NavigationSessionTests {
  /// 1 km to the north, with one turn half way.
  private static let route: Route = {
    let json = """
      {"distanceMeters":1112,"durationSeconds":100,
       "geometry":{"type":"LineString","coordinates":[[-8,12],[-8,12.005],[-8,12.01]]},
       "legs":[{"distanceMeters":1112,"durationSeconds":100,"maneuvers":[
         {"type":"depart","distanceMeters":556,"durationSeconds":50,
          "location":{"latitude":12,"longitude":-8}},
         {"type":"turn","modifier":"left","distanceMeters":556,"durationSeconds":50,
          "location":{"latitude":12.005,"longitude":-8},"voiceInstruction":"Turn left"},
         {"type":"arrive","distanceMeters":0,"durationSeconds":0,
          "location":{"latitude":12.01,"longitude":-8}}]}]}
      """
    return try! OamCoding.decoder().decode(Route.self, from: Data(json.utf8))
  }()

  private let origin = LatLng(12, -8)
  private let destination = LatLng(12.01, -8)

  private func session(
    now: @escaping @Sendable () -> Date = { Date() },
    loader: @escaping NavigationSession.RouteLoader = { _, _ in route }
  ) throws -> NavigationSession {
    try NavigationSession(destination: destination, now: now, loader: loader)
  }

  @Test func drivesToTheEnd() async throws {
    let clock = Locked(Date(timeIntervalSince1970: 0))
    let session = try session(now: { clock.withLock { $0 } })
    let events = session.events
    let state = try await session.start(origin)
    #expect(state.status == .navigating)
    #expect(session.route == Self.route)
    let drive = try RouteDrive(Self.route.geometry.points)
    for meters in stride(from: 0, through: drive.lengthMeters + 25, by: 25) {
      clock.withLock { $0 += 5 }
      session.updatePosition(drive.at(meters: meters).point)
    }
    #expect(session.state.status == .arrived)
    var spoken: [String] = []
    for await event in events {
      if case .announcement(let call) = event, let text = call.text { spoken.append(text) }
      if case .arrival = event { break }
    }
    #expect(spoken == ["Turn left", "Turn left", "Turn left"])
  }

  @Test func givesEveryEventToEveryStream() async throws {
    let session = try session()
    let (first, second) = (session.events, session.events)
    try await session.start(origin)
    let expected = session.activity.sentEvents
    #expect(expected > 0)
    for stream in [first, second] {
      var iterator = stream.makeAsyncIterator()
      var count = 0
      while count < expected, await iterator.next() != nil { count += 1 }
      #expect(count == expected)
    }
  }

  @Test func givesNothingAfterStopEvenWhatWasWaiting() async throws {
    let session = try session()
    var events = session.events.makeAsyncIterator()
    try await session.start(origin)
    session.stop()
    #expect(session.updatePosition(origin).status == .stopped)
    // The same stream goes on with the next trip.
    let before = session.activity.sentEvents
    try await session.start(origin)
    for _ in before..<session.activity.sentEvents {
      if case .progress(let state) = await events.next() { #expect(state.status == .navigating) }
    }
  }

  @Test func endsTheStreamsWithTheSession() async throws {
    var session: NavigationSession? = try session()
    let events = try #require(session?.events)
    session = nil
    for await _ in events { Issue.record("No event was sent") }
  }

  @Test func rethrowsTheErrorOfTheFirstRequest() async throws {
    let session = try session(loader: { _, _ in throw URLError(.notConnectedToInternet) })
    let error = try #require(
      await #expect(throws: URLError.self) { try await session.start(origin) })
    #expect(error.code == .notConnectedToInternet)
    #expect(session.state.status == .idle)
  }

  @Test func refusesAStopThatIsNotAPosition() {
    #expect(throws: NavigationError.self) {
      try NavigationSession(destination: LatLng(120, 0)) { _, _ in nil }
    }
  }

  @Test func canBeFedFromAnyThread() async throws {
    let session = try session()
    try await session.start(origin)
    await withTaskGroup(of: Void.self) { group in
      for i in 0..<200 {
        group.addTask { [origin] in
          session.updatePosition(LatLng(origin.latitude + Double(i % 5) * 1e-6, origin.longitude))
        }
      }
    }
    #expect(session.state.status == .navigating)
  }

  @Test func asksTheAPIForTheLanguageAndTheMode() async throws {
    let server = FakeServer([.data("{\"routes\":[]}")])
    let session = try NavigationSession(
      client: server.client(), destination: destination,
      options: NavigationOptions(mode: .motorcycle, lang: "fr", avoid: [.tolls]))
    let error = try #require(
      await #expect(throws: NavigationError.self) { try await session.start(origin) })
    #expect(error.code == .invalidRoute)
    #expect(
      server.requests[0].url?.query
        == "from=12%2C-8&to=12.01%2C-8&mode=motorcycle&language=fr&avoid=tolls")
  }
}
