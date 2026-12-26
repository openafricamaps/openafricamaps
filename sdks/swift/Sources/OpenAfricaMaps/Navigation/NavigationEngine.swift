import Foundation

// Same engine as `NavigationSession` in the TypeScript SDK: a change here goes
// there too. `NavigationParityTests` replays the same drives in both.

/// Slack around a fix-to-fix move before it is called a jump.
private let jumpMarginMeters = 50.0
/// Consistent "impossible" fixes after which the new place is believed.
private let jumpConfirmations = 3
/// Consistent matches needed to pick up the route again after losing it.
private let rejoinConfirmations = 3
private let searchMarginMeters = 60.0
private let backtrackMeters = 50.0
/// Weight of an along-route mismatch against a lateral one.
private let alongWeight = 0.25
private let maxHeadingPenaltyMeters = 40.0
private let headingToleranceDegrees = 60.0
/// Below this speed the GPS heading is noise.
private let minHeadingSpeed = 1.5
private let minCourseMeters = 10.0
/// A manoeuvre passed between two fixes is still announced within this distance.
private let lateAnnouncementMeters = 30.0
/// Going back this far before a manoeuvre makes it the next one again.
private let maneuverRetreatMeters = 40.0
private let stationarySpeed = 0.5
/// Inertia of the pace: the first minutes must not swing the arrival time.
private let pacePriorSeconds = 120.0
private let paceMemorySeconds = 600.0

/// The rules of the navigation, without any task nor lock: `NavigationSession`
/// adds them around. Times are in milliseconds, as in the TypeScript engine.
struct NavigationEngine {
  struct Fix {
    let point: LatLng
    let heading: Double?
    let speed: Double?
    let at: Double
  }

  /// A route to ask for. Give the answer to `finishReroute`.
  struct RerouteRequest: Sendable {
    let id: Int
    let epoch: Int
    let origin: LatLng
    let destination: LatLng
    fileprivate let heading: Double?
    fileprivate let speed: Double?
    fileprivate let at: Double
  }

  /// Built when the events are delivered, on the state of that moment.
  private enum Pending {
    case progress, offRoute, rerouting, arrival
    case rerouted(Route)
    case ready(NavigationEvent)
  }

  private enum Verdict {
    case ok, jump, relocated
  }

  let stops: [LatLng]
  let options: NavigationOptions
  private let now: @Sendable () -> Date

  private(set) var status = NavigationStatus.idle
  /// Changes on start and stop: anything started under another epoch is void.
  private(set) var epoch = 0
  private var outbox: [Pending] = []
  /// Routes to ask for since the last `takeRequests()`.
  private var requests: [RerouteRequest] = []

  private var legs: [RouteLine] = []
  private var legIndex = 0
  private var stepIndex = 0
  private var along = 0.0
  private var maxAlong = 0.0
  private var lateral: Double?

  private var lastFix: Fix?
  private var suspectFix: Fix?
  private var suspectCount = 0

  /// Distance and start time of the movement since the last fix matched to the route.
  private var travelled = 0.0
  private var matchedAt = 0.0
  private var missCount = 0
  private var candidate: (along: Double, count: Int)?

  /// False until the vehicle first reaches the route (it may start in a courtyard).
  private var joined = true
  private var joinOffset = 0.0

  private var offRoute = false
  private var offSince: Double?
  private var offCount = 0

  private var lastRequestId = 0
  /// Answers to requests up to this one are ignored.
  private var settledRequestId = 0
  private var pending: [Int: Double] = [:]
  private var lastAttemptAt = -Double.infinity

  private var movingSeconds = 0.0
  private var plannedSeconds = 0.0

  init(stops: [LatLng], options: NavigationOptions, now: @escaping @Sendable () -> Date) throws {
    for stop in stops { try requireValid(stop) }
    self.stops = stops
    self.options = options
    self.now = now
  }

  var route: Route? { legs.indices.contains(legIndex) ? legs[legIndex].route : nil }
  var routes: [Route] { legs.dropFirst(legIndex).map(\.route) }

  /// Rounded: a date does not hold milliseconds exactly.
  private func clock() -> Double { (now().timeIntervalSince1970 * 1000).rounded() }

  // ── Life of the trip ──────────────────────────────────────────────────────

  /// Returns the epoch to give back to `begin` or `fail`.
  mutating func prepare(_ origin: LatLng, plannedRoutes: Int?) throws -> Int {
    if status == .starting || status == .navigating {
      throw NavigationError(.alreadyStarted, "This navigation session is already running.")
    }
    try requireValid(origin)
    if let plannedRoutes, plannedRoutes != stops.count {
      throw NavigationError(
        .invalidRoute,
        "Expected \(stops.count) route(s), one per leg, got \(plannedRoutes).")
    }
    reset()
    epoch += 1
    status = .starting
    lastFix = Fix(point: origin, heading: nil, speed: nil, at: clock())
    startFix = lastFix
    return epoch
  }

  private var startFix: Fix?

  mutating func begin(_ legs: [RouteLine], epoch: Int) {
    guard epoch == self.epoch, let origin = startFix, let fix = lastFix else { return }
    self.legs = legs
    status = .navigating
    enterLeg(origin)
    advance(fix, previous: nil)
  }

  /// False when the trip was stopped meanwhile: its error no longer matters.
  mutating func fail(epoch: Int) -> Bool {
    guard epoch == self.epoch else { return false }
    status = .idle
    return true
  }

  mutating func stop() {
    epoch += 1
    outbox = []
    requests = []
    cancelRequests()
    if status != .arrived { status = .stopped }
  }

  mutating func update(_ point: LatLng, heading: Double?, speed: Double?) {
    guard status == .starting || status == .navigating else { return }
    guard point.isValid else {
      report(NavigationError(.invalidPosition, "Ignored an invalid position (\(point))."))
      return
    }
    let fix = Fix(
      point: point,
      // Some devices send -1 for "unknown".
      heading: usable(heading)?.truncatingRemainder(dividingBy: 360),
      speed: usable(speed),
      at: clock()
    )
    if status == .starting {
      // The route is still loading: remember where the vehicle is by then.
      lastFix = fix
      return
    }

    let verdict = screen(fix)
    if verdict == .jump {
      report(NavigationError(.gpsJump, "Ignored an impossible GPS jump."))
      return
    }
    let previous = lastFix
    lastFix = fix
    if let previous { travelled += distanceMeters(previous.point, fix.point) }
    // After a real relocation nothing links the vehicle to its old progress.
    if verdict == .relocated { missCount = rejoinConfirmations }
    advance(fix, previous: previous)
  }

  /// Gives up the next waypoint and heads for the following stop.
  mutating func skipWaypoint() {
    guard status == .navigating, let fix = lastFix, legIndex < legs.count - 1 else { return }
    cancelRequests()
    legIndex += 1
    enterLeg(fix)
    // The next leg starts at the skipped stop: being away from it must trigger
    // a reroute, unlike a trip starting beside the road.
    joined = true
    missCount = rejoinConfirmations
    lastAttemptAt = -.infinity
    outbox.append(.progress)
  }

  // ── Position tracking ─────────────────────────────────────────────────────

  /// Rejects teleports, unless several fixes in a row agree on the new place.
  private mutating func screen(_ fix: Fix) -> Verdict {
    guard let lastFix, !isReachable(lastFix, fix) else {
      suspectFix = nil
      suspectCount = 0
      return .ok
    }
    if let suspectFix, isReachable(suspectFix, fix) {
      suspectCount += 1
    } else {
      suspectCount = 1
    }
    suspectFix = fix
    if suspectCount < jumpConfirmations { return .jump }
    suspectFix = nil
    suspectCount = 0
    return .relocated
  }

  private func isReachable(_ from: Fix, _ to: Fix) -> Bool {
    let seconds = max(0, to.at - from.at) / 1000
    return distanceMeters(from.point, to.point) <= jumpMarginMeters + options.maxSpeed * seconds
  }

  /// One accepted fix: match, off-route check, stops, announcements, reroute.
  private mutating func advance(_ fix: Fix, previous: Fix?) {
    let course = courseOf(fix, previous)
    let before = along
    let leg = legIndex
    let wasFollowing = missCount == 0
    let matched = matchPosition(fix, course: course, previous: previous)

    if matched, wasFollowing, leg == legIndex, let previous {
      learnPace(fix, previous: previous, before: before)
    }
    trackOffRoute(fix, matched: matched)
    checkStops(fix, matched: matched)

    if status == .navigating {
      if matched && !offRoute { announce() }
      if offRoute && options.autoReroute && canReroute(at: fix.at) { requestReroute() }
    }
    outbox.append(.progress)
  }

  /// Projects the fix on the route.
  ///
  /// The search is limited to what the vehicle can have driven since its last
  /// matched position. That is what keeps the projection from jumping to a later
  /// pass when the route crosses itself or comes back along the same street.
  private mutating func matchPosition(_ fix: Fix, course: Double?, previous: Fix?) -> Bool {
    let reach =
      min(travelled * 3, options.maxSpeed * max(0, fix.at - matchedAt) / 1000) + searchMarginMeters
    let expected = along + travelled
    let local = match(
      legIndex, fix, course: course, from: along - backtrackMeters - travelled * 1.5,
      to: along + reach, expected: expected)
    lateral = local.lateral

    if missCount < 2 {
      if local.lateral <= options.offRouteThresholdMeters {
        accept(local, fix)
        return true
      }
      if matchNextLeg(fix, course: course, reach: reach, expected: expected) { return true }
    }

    // Lost for several fixes: any part of the route may be next, but a single
    // fix is not proof, the vehicle may only be crossing it.
    let leg = legs[legIndex]
    let anywhere = match(
      legIndex, fix, course: course, from: 0, to: leg.total, expected: expected)
    let plausible =
      anywhere.lateral <= options.offRouteThresholdMeters
      && leg.headingGap(at: anywhere.along, course: course) <= headingToleranceDegrees
    if plausible {
      let step = previous.map { distanceMeters($0.point, fix.point) } ?? 0
      var count = 1
      if let candidate, abs(anywhere.along - candidate.along) <= step * 1.5 + 30 {
        count = candidate.count + 1
      }
      candidate = (anywhere.along, count)
      if count >= rejoinConfirmations {
        accept(anywhere, fix)
        maxAlong = anywhere.along
        return true
      }
    } else {
      candidate = nil
    }
    missCount += 1
    return false
  }

  /// A stop passed between two distant fixes: the vehicle is already on the next leg.
  private mutating func matchNextLeg(
    _ fix: Fix, course: Double?, reach: Double, expected: Double
  ) -> Bool {
    let total = legs[legIndex].total
    let rest = total - along
    guard legIndex + 1 < legs.count, rest <= reach else { return false }
    let next = match(
      legIndex + 1, fix, course: course, from: 0, to: reach - rest, expected: expected - total)
    if next.lateral > options.offRouteThresholdMeters { return false }
    completeStop(fix)
    accept(next, fix)
    return true
  }

  private func match(
    _ index: Int, _ fix: Fix, course: Double?, from: Double, to: Double, expected: Double
  ) -> RouteLine.Match {
    let leg = legs[index]
    var best: RouteLine.Match?
    var bestScore = Double.infinity
    var nearest: RouteLine.Match?
    for i in 0..<leg.points.count - 1 {
      if leg.cumulative[i + 1] < from || leg.cumulative[i] > to { continue }
      let match = leg.project(i, fix.point, from: from, to: to)
      if nearest.map({ match.lateral < $0.lateral }) ?? true { nearest = match }
      if match.lateral > options.offRouteThresholdMeters { continue }
      let gap =
        course.map { angleBetween($0, bearingDegrees(leg.points[i], leg.points[i + 1])) } ?? 0
      let excess = max(0, gap - headingToleranceDegrees)
      let score =
        match.lateral + alongWeight * abs(match.along - expected)
        + maxHeadingPenaltyMeters * excess / (180 - headingToleranceDegrees)
      if score < bestScore {
        bestScore = score
        best = match
      }
    }
    return best ?? nearest
      ?? RouteLine.Match(along: along, lateral: distanceMeters(leg.points[0], fix.point))
  }

  private mutating func accept(_ match: RouteLine.Match, _ fix: Fix) {
    along = match.along
    maxAlong = max(maxAlong, match.along)
    lateral = match.lateral
    travelled = 0
    matchedAt = fix.at
    missCount = 0
    candidate = nil
    joined = true
  }

  /// Off route = too far from the line, or clearly driving back along it, for long enough.
  private mutating func trackOffRoute(_ fix: Fix, matched: Bool) {
    let isOff: Bool
    if matched {
      isOff = maxAlong - along > 2 * options.offRouteThresholdMeters
    } else {
      let lateral = lateral ?? 0
      if !joined { joinOffset = min(joinOffset, lateral) }
      isOff = lateral > options.offRouteThresholdMeters + (joined ? 0 : joinOffset)
      // Close to the line but not confirmed yet: no verdict either way.
      if !isOff && offRoute { return }
    }

    if !isOff {
      // Back on the planned route: a reroute still in flight is now useless.
      if offRoute { cancelRequests() }
      offRoute = false
      offSince = nil
      offCount = 0
      return
    }
    let since = offSince ?? fix.at
    offSince = since
    offCount += 1
    if !offRoute && offCount >= 2 && fix.at - since >= options.offRouteWindow * 1000 {
      offRoute = true
      outbox.append(.offRoute)
    }
  }

  private mutating func learnPace(_ fix: Fix, previous: Fix, before: Double) {
    let seconds = max(0, fix.at - previous.at) / 1000
    if seconds == 0 { return }
    let speed = fix.speed ?? distanceMeters(previous.point, fix.point) / seconds
    // A delivery stop says nothing about how fast the vehicle drives.
    if speed < stationarySpeed { return }
    let leg = legs[legIndex]
    let decay = exp(-seconds / paceMemorySeconds)
    movingSeconds = movingSeconds * decay + seconds
    plannedSeconds = max(
      0, plannedSeconds * decay + leg.seconds(at: along) - leg.seconds(at: before))
  }

  /// Actual over planned driving time: above 1 when slower than the API expected.
  private var pace: Double {
    clamp((movingSeconds + pacePriorSeconds) / (plannedSeconds + pacePriorSeconds), 0.5, 2)
  }

  // ── Stops ─────────────────────────────────────────────────────────────────

  private mutating func checkStops(_ fix: Fix, matched: Bool) {
    var onRoute = matched
    let radius = options.arrivalRadiusMeters
    while status == .navigating {
      let remaining = legs[legIndex].total - along
      let direct = distanceMeters(fix.point, stops[legIndex])
      // Passing close to the stop on another carriageway, with a long way left
      // on the route, is not an arrival.
      let reached =
        (onRoute && remaining <= radius)
        || (direct <= radius && (!onRoute || remaining <= 4 * radius))
      if !reached { return }
      completeStop(fix)
      if status != .navigating { return }
      let first = match(
        legIndex, fix, course: nil, from: 0, to: searchMarginMeters, expected: 0)
      onRoute = first.lateral <= options.offRouteThresholdMeters
      if onRoute { accept(first, fix) }
    }
  }

  /// Marks the current stop as reached, then moves to the next leg or ends the trip.
  private mutating func completeStop(_ fix: Fix) {
    let steps = legs[legIndex].steps
    if let last = steps.last, last.maneuver.type == .arrive, !last.fired.contains(.now) {
      queueAnnouncement(steps.count - 1, .now, left: 0)
    }
    cancelRequests()
    offRoute = false

    if legIndex == legs.count - 1 {
      along = legs[legIndex].total
      stepIndex = steps.count
      status = .arrived
      outbox.append(.arrival)
      return
    }
    outbox.append(.ready(.waypoint(index: legIndex, location: stops[legIndex])))
    legIndex += 1
    enterLeg(fix)
  }

  /// Resets the progress on the current leg, for a vehicle located at `fix`.
  private mutating func enterLeg(_ fix: Fix) {
    let start = match(legIndex, fix, course: nil, from: 0, to: searchMarginMeters, expected: 0)
    along = 0
    maxAlong = 0
    stepIndex = 0
    lateral = start.lateral
    joined = start.lateral <= options.offRouteThresholdMeters
    joinOffset = start.lateral
    travelled = lastFix.map { distanceMeters(fix.point, $0.point) } ?? 0
    matchedAt = fix.at
    missCount = 0
    candidate = nil
    offRoute = false
    offSince = nil
    offCount = 0
  }

  // ── Manoeuvres and announcements ──────────────────────────────────────────

  private mutating func announce() {
    let steps = legs[legIndex].steps
    let previousIndex = stepIndex
    var index = stepIndex
    while index > 0 && steps[index - 1].along - along > maneuverRetreatMeters { index -= 1 }
    var missed: Int?
    while index < steps.count && steps[index].maneuver.type != .arrive
      && steps[index].along <= along
    {
      let isRecent = along - steps[index].along <= lateAnnouncementMeters
      missed = isRecent && !steps[index].fired.contains(.now) ? index : nil
      index += 1
    }
    stepIndex = index

    let next = index < steps.count ? steps[index] : nil
    let left = next.map { $0.along - along }
    if index != previousIndex {
      outbox.append(
        .ready(.maneuver(next?.maneuver, distanceMeters: left.map { Int($0.rounded()) })))
    }

    var stage: AnnouncementStage?
    if let next, let left { stage = stageOf(next, left: left) }
    // Two manoeuvres at once: only the one still ahead is worth saying.
    if let missed, stage != .now { queueAnnouncement(missed, .now, left: 0) }
    if let next, let left, let stage, !next.fired.contains(stage) {
      queueAnnouncement(index, stage, left: left)
    }
  }

  private func stageOf(_ step: RouteLine.Step, left: Double) -> AnnouncementStage? {
    // The arrival itself is announced when the stop is reached.
    if left <= options.nowMeters && step.maneuver.type != .arrive { return .now }
    if left <= options.nearMeters { return .near }
    return left <= options.farMeters ? .far : nil
  }

  private mutating func queueAnnouncement(_ step: Int, _ stage: AnnouncementStage, left: Double) {
    // Reaching a stage makes the earlier ones obsolete.
    for earlier in AnnouncementStage.allCases {
      legs[legIndex].steps[step].fired.insert(earlier)
      if earlier == stage { break }
    }
    let maneuver = legs[legIndex].steps[step].maneuver
    let premature = maneuver.type == .arrive && stage != .now
    outbox.append(
      .ready(
        .announcement(
          NavigationAnnouncement(
            stage: stage,
            maneuver: maneuver,
            distanceMeters: max(0, Int(left.rounded())),
            text: premature ? nil : maneuver.voiceInstruction
          ))))
  }

  // ── Rerouting ─────────────────────────────────────────────────────────────

  private func canReroute(at time: Double) -> Bool {
    if time - lastAttemptAt < options.rerouteCooldown * 1000 { return false }
    // One request at a time, but a lost one must not block the trip.
    return pending.values.allSatisfy { time - $0 >= options.rerouteTimeout * 1000 }
  }

  /// Does nothing unless a trip is running.
  mutating func requestReroute() {
    guard status == .navigating, let from = lastFix else { return }
    lastRequestId += 1
    pending[lastRequestId] = clock()
    lastAttemptAt = clock()
    outbox.append(.rerouting)
    requests.append(
      RerouteRequest(
        id: lastRequestId, epoch: epoch, origin: from.point, destination: stops[legIndex],
        heading: from.heading, speed: from.speed, at: from.at))
  }

  mutating func finishReroute(_ request: RerouteRequest, _ answer: Result<RouteLine, any Error>) {
    // Stopped, back on route, stop reached, or a newer answer already applied.
    if request.epoch != epoch || request.id <= settledRequestId { return }
    pending[request.id] = nil
    lastAttemptAt = clock()

    switch answer {
    case .failure(let error):
      report(
        NavigationError(
          .rerouteFailed, "Rerouting failed; the previous route is kept.", cause: error))
    case .success(let line):
      apply(line, request)
    }
  }

  private mutating func apply(_ line: RouteLine, _ request: RerouteRequest) {
    let from = Fix(
      point: request.origin, heading: request.heading, speed: request.speed, at: request.at)
    settledRequestId = request.id
    pending = pending.filter { $0.key > request.id }
    var line = line
    // "Head out on…" makes no sense while already driving.
    if line.steps.first?.maneuver.type == .depart {
      line.steps[0].fired = Set(AnnouncementStage.allCases)
    }
    legs[legIndex] = line
    enterLeg(from)
    outbox.append(.rerouted(line.route))
    // The vehicle kept moving while the request was in flight.
    if let lastFix { advance(lastFix, previous: from) }
    // Following the new route: a newer answer would only replace it for nothing.
    if missCount == 0 { cancelRequests() }
  }

  private mutating func cancelRequests() {
    settledRequestId = lastRequestId
    pending = [:]
  }

  // ── State and events ──────────────────────────────────────────────────────

  private mutating func reset() {
    cancelRequests()
    legs = []
    legIndex = 0
    stepIndex = 0
    along = 0
    maxAlong = 0
    lateral = nil
    suspectFix = nil
    suspectCount = 0
    offRoute = false
    lastAttemptAt = -.infinity
    movingSeconds = 0
    plannedSeconds = 0
  }

  func snapshot() -> NavigationState {
    var state = NavigationState(status: status, position: lastFix?.point)
    guard legs.indices.contains(legIndex) else { return state }
    let leg = legs[legIndex]
    let pace = pace
    let stopMeters = leg.total - along
    let stopSeconds = (leg.seconds(at: leg.total) - leg.seconds(at: along)) * pace
    var meters = stopMeters
    var seconds = stopSeconds
    for later in legs.dropFirst(legIndex + 1) {
      meters += later.total
      seconds += later.seconds(at: later.total) * pace
    }
    state.snappedPosition = leg.point(at: along)
    state.distanceFromRouteMeters = lateral
    state.isOffRoute = offRoute
    state.isRerouting = !pending.isEmpty
    state.remainingDistanceMeters = meters
    state.remainingDurationSeconds = seconds
    state.eta = now().addingTimeInterval(seconds)
    if status != .arrived {
      state.nextStop = NavigationStop(
        index: legIndex,
        isDestination: legIndex == legs.count - 1,
        location: stops[legIndex],
        distanceMeters: stopMeters,
        durationSeconds: stopSeconds
      )
      if stepIndex < leg.steps.count {
        state.nextManeuver = leg.steps[stepIndex].maneuver
        state.distanceToNextManeuverMeters = max(0, leg.steps[stepIndex].along - along)
      }
    }
    return state
  }

  private mutating func report(_ error: NavigationError) {
    outbox.append(.ready(.error(error)))
  }

  /// The events since the last call, once the state is consistent again.
  mutating func takeEvents() -> [NavigationEvent] {
    guard !outbox.isEmpty else { return [] }
    let state = snapshot()
    defer { outbox = [] }
    return outbox.map { pending in
      switch pending {
      case .progress: .progress(state)
      case .offRoute: .offRoute(state)
      case .rerouting: .rerouting(state)
      case .arrival: .arrival(state)
      case .rerouted(let route): .rerouted(route, state)
      case .ready(let event): event
      }
    }
  }

  mutating func takeRequests() -> [RerouteRequest] {
    defer { requests = [] }
    return requests
  }
}

func requireValid(_ point: LatLng) throws {
  guard point.isValid else {
    throw NavigationError(.invalidPosition, "Invalid coordinate: \(point).")
  }
}

private func usable(_ value: Double?) -> Double? {
  guard let value, value.isFinite, value >= 0 else { return nil }
  return value
}

/// Direction of travel: the GPS heading when it is reliable, else the last move.
private func courseOf(_ fix: NavigationEngine.Fix, _ previous: NavigationEngine.Fix?) -> Double? {
  if let heading = fix.heading, fix.speed.map({ $0 >= minHeadingSpeed }) ?? true { return heading }
  if let previous, distanceMeters(previous.point, fix.point) >= minCourseMeters {
    return bearingDegrees(previous.point, fix.point)
  }
  return nil
}
