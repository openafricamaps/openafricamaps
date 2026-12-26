import Foundation
import Testing

@testable import OpenAfricaMaps

/// Replays the drives of the TypeScript engine, recorded by
/// `packages/flutter/tool/record-navigation.mjs`: same positions, same answers,
/// same events.
struct NavigationParityTests {
  struct Recording: Decodable, Sendable {
    let routes: [OamJSON]
    let drives: [Drive]
  }

  struct Drive: Decodable, Sendable, CustomTestStringConvertible {
    let name: String
    let options: OamJSON
    let log: [OamJSON]
    var testDescription: String { name }
  }

  private static let recording: Recording = {
    let file = packages.appendingPathComponent("flutter/test/fixtures/navigation_drives.json")
    // Without the file, `theRecordingIsComplete` fails.
    return (try? JSONDecoder().decode(Recording.self, from: Data(contentsOf: file)))
      ?? Recording(routes: [], drives: [])
  }()

  @Test func theRecordingIsComplete() {
    #expect(Self.recording.drives.count >= 46)
  }

  @Test(arguments: recording.drives)
  func givesTheSameEvents(_ drive: Drive) async throws {
    let requests = RouteRequests()
    let clock = Locked(Date(timeIntervalSince1970: 0))
    let waypoints = (drive.options["waypoints"].array ?? []).map(point)
    let stops = waypoints + [point(drive.options["destination"])]
    let session = try NavigationSession(
      destination: stops[stops.count - 1], waypoints: waypoints, options: options(drive.options),
      now: { clock.withLock { $0 } }, loader: { try await requests.load($0, $1) })
    var events = session.events.makeAsyncIterator()
    var readEvents = 0
    /// Trips being started, and those that could not.
    let starts = Locked((running: 0, failed: 0))

    var line = 0
    while line < drive.log.count {
      let call = drive.log[line]
      line += 1
      let place = "\(call["op"].string ?? "?") at line \(line)"
      clock.withLock { $0 = Date(timeIntervalSince1970: (call["at"].double ?? 0) / 1000) }

      switch call["op"].string {
      case "start":
        let origin = point(call["from"])
        let planned = try call["routes"].array?.map {
          try Self.recording.routes[#require($0.int)].decode(Route.self)
        }
        let known = requests.count
        let done = Locked(false)
        starts.withLock { $0.running += 1 }
        Task {
          let failed: Bool
          do {
            try await session.start(origin, routes: planned)
            failed = false
          } catch {
            failed = true
          }
          starts.withLock { $0 = ($0.running - 1, $0.failed + (failed ? 1 : 0)) }
          done.withLock { $0 = true }
        }
        try await until(place) {
          done.withLock { $0 } || requests.count == known + stops.count
        }
        // The legs are asked for together; the recording numbers them in order.
        requests.groupStart(from: known, stops: stops)
      case "fix":
        let fix = call["fix"]
        // JSON has no NaN: the recording holds null.
        session.updatePosition(
          LatLng(fix[0].double ?? .nan, fix[1].double ?? .nan),
          heading: fix[2].double, speed: fix[3].double)
      case "reroute":
        let before = session.activity.sentEvents
        Task { await session.reroute() }
        try await until(place) { session.activity.sentEvents > before }
      case "skip": session.skipWaypoint()
      case "stop": session.stop()
      case "answer":
        try requests.answer(
          #require(call["id"].int),
          Result {
            if call["failed"] == true { throw URLError(.notConnectedToInternet) }
            return try call["data"].decode(DirectionsResult.self).routes.first
          })
      default: Issue.record("Unknown line: \(call)")
      }
      // Everything is asked for, and every answer has had its effect.
      try await until(place) {
        requests.pending(ofStart: false) == session.activity.openReroutes
          && (starts.withLock { $0.running } == 0 || requests.pending(ofStart: true) > 0)
      }

      var expected: [OamJSON] = []
      while line < drive.log.count, drive.log[line]["op"].isNull {
        let entry = drive.log[line]
        line += 1
        if !entry["event"].isNull { expected.append(entry["event"]) }
        if !entry["state"].isNull { compare(session.state, entry["state"], place) }
      }
      var actual: [OamJSON] = []
      while readEvents < session.activity.sentEvents {
        readEvents += 1
        if let line = try #require(await events.next()).line { actual.append(line) }
      }
      let failed = starts.withLock { starts in
        defer { starts.failed = 0 }
        return starts.failed
      }
      actual += Array(repeating: ["start failed"], count: failed)
      #expect(actual == expected, "\(place)")
    }
    requests.failAll()
  }

  private func compare(_ state: NavigationState, _ expected: OamJSON, _ place: String) {
    let actual: [OamJSON] = [
      .string(state.status.rawValue),
      .bool(state.isOffRoute),
      .bool(state.isRerouting),
      .number(state.remainingDistanceMeters),
      .number(state.remainingDurationSeconds),
      state.distanceToNextManeuverMeters.map(OamJSON.number) ?? .null,
      state.nextManeuver.map { .string($0.type.rawValue) } ?? .null,
      state.nextStop.map { .int($0.index) } ?? .null,
    ]
    #expect(expected.array?.count == actual.count)
    for (i, value) in actual.enumerated() {
      if i != 7, let value = value.double, let wanted = expected[i].double {
        #expect(abs(value - wanted) <= 0.06, "\(place), value \(i)")
      } else {
        #expect(value == expected[i], "\(place), value \(i)")
      }
    }
  }
}

extension NavigationEvent {
  /// As the recording writes it, which leaves out the progress.
  fileprivate var line: OamJSON? {
    switch self {
    case .progress: nil
    case .announcement(let call):
      [
        "announcement", .string(call.stage.rawValue), .string(call.maneuver.type.rawValue),
        .int(call.distanceMeters), call.text.map(OamJSON.string) ?? .null,
      ]
    case .maneuver(let maneuver, let meters):
      [
        "maneuver", maneuver.map { .string($0.type.rawValue) } ?? .null,
        meters.map(OamJSON.int) ?? .null,
      ]
    case .offRoute: ["offroute"]
    case .rerouting: ["rerouting"]
    case .rerouted(let route, _): ["rerouted", .number(route.distanceMeters)]
    case .waypoint(let index, _): ["waypoint", .int(index)]
    case .arrival: ["arrival"]
    case .error(let error): ["error", .string(error.code.rawValue)]
    }
  }
}

/// `[latitude, longitude]` or an object.
private func point(_ json: OamJSON) -> LatLng {
  if let latitude = json[0].double, let longitude = json[1].double {
    return LatLng(latitude, longitude)
  }
  return LatLng(json["latitude"].double ?? .nan, json["longitude"].double ?? .nan)
}

private func options(_ json: OamJSON) -> NavigationOptions {
  var options = NavigationOptions()
  func set<Value>(_ path: WritableKeyPath<NavigationOptions, Value>, _ value: Value?) {
    if let value { options[keyPath: path] = value }
  }
  func seconds(_ key: String) -> TimeInterval? { json[key].double.map { $0 / 1000 } }
  set(\.autoReroute, json["autoReroute"].bool)
  set(\.offRouteThresholdMeters, json["offRouteThresholdMeters"].double)
  set(\.offRouteWindow, seconds("offRouteWindowMs"))
  set(\.rerouteCooldown, seconds("rerouteCooldownMs"))
  set(\.rerouteTimeout, seconds("rerouteTimeoutMs"))
  set(\.arrivalRadiusMeters, json["arrivalRadiusMeters"].double)
  set(\.maxSpeed, json["maxSpeedMps"].double)
  return options
}
