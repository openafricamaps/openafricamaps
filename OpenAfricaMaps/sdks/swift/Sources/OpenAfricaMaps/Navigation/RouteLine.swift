import Foundation

/// One route between two consecutive stops, measured once.
struct RouteLine: Sendable {
  struct Step: Sendable {
    let maneuver: RouteManeuver
    /// Distance from the start of the leg, in metres.
    let along: Double
    var fired: Set<AnnouncementStage> = []
  }

  struct Match: Sendable {
    /// Distance from the start of the leg to the projected point.
    let along: Double
    /// Distance from the position to the line.
    let lateral: Double
  }

  private struct Moment: Sendable {
    let along: Double
    let seconds: Double
  }

  let route: Route
  let points: [LatLng]
  /// Distance from the start of the leg to each point.
  let cumulative: [Double]
  let total: Double
  var steps: [Step] = []
  /// Planned seconds elapsed at given distances, for the arrival time.
  private var timeline: [Moment] = []

  init(_ route: Route) throws {
    guard route.legs.count <= 1 else {
      throw NavigationError(
        .invalidRoute, "Multi-leg routes are not supported: pass one route per leg.")
    }
    let points = route.geometry.points
    guard points.count >= 2, points.count == route.geometry.coordinates.count,
      points.allSatisfy(\.isValid)
    else {
      throw NavigationError(.invalidRoute, "The route geometry is unusable.")
    }
    var cumulative = [0.0]
    cumulative.reserveCapacity(points.count)
    for i in 1..<points.count {
      cumulative.append(cumulative[i - 1] + distanceMeters(points[i - 1], points[i]))
    }
    self.route = route
    self.points = points
    self.cumulative = cumulative
    total = cumulative[cumulative.count - 1]

    let maneuvers = route.legs.first?.maneuvers ?? []
    let positions = place(maneuvers)
    timeline = buildTimeline(maneuvers, positions)
    for (maneuver, along) in zip(maneuvers, positions) {
      if let along { steps.append(Step(maneuver: maneuver, along: along)) }
    }
  }

  /// Closest point of segment `i`, restricted to the part between `from` and `to`.
  func project(_ i: Int, _ position: LatLng, from: Double, to: Double) -> Match {
    let a = points[i]
    let b = points[i + 1]
    let start = cumulative[i]
    let length = cumulative[i + 1] - start
    var t = 0.0
    if length > 0 {
      let segment = offsetMeters(a, b)
      let target = offsetMeters(a, position)
      t = (target.x * segment.x + target.y * segment.y) / (length * length)
      let low = clamp((from - start) / length, 0, 1)
      let high = clamp((to - start) / length, 0, 1)
      t = clamp(t, low, high)
    }
    return Match(
      along: start + t * length, lateral: distanceMeters(interpolate(a, b, t), position))
  }

  func seconds(at along: Double) -> Double {
    for i in 1..<max(1, timeline.count) {
      let a = timeline[i - 1]
      let b = timeline[i]
      if along <= b.along {
        let ratio = (along - a.along) / (b.along - a.along)
        return a.seconds + max(0, ratio) * (b.seconds - a.seconds)
      }
    }
    return timeline[timeline.count - 1].seconds
  }

  func point(at along: Double) -> LatLng {
    let i = segment(at: along)
    let length = cumulative[i + 1] - cumulative[i]
    let t = length > 0 ? clamp((along - cumulative[i]) / length, 0, 1) : 0
    return interpolate(points[i], points[i + 1], t)
  }

  /// Direction of the road, in degrees.
  func heading(at along: Double) -> Double {
    let i = segment(at: along)
    return bearingDegrees(points[i], points[i + 1])
  }

  func headingGap(at along: Double, course: Double?) -> Double {
    guard let course else { return 0 }
    return angleBetween(course, heading(at: along))
  }

  private func segment(at along: Double) -> Int {
    var i = 0
    while i < points.count - 2 && cumulative[i + 1] < along { i += 1 }
    return i
  }

  /// Finds where each manoeuvre sits on the line (nil = not on it).
  ///
  /// `distanceMeters` cannot simply be added up: the API trims both ends of the
  /// geometry and absorbs micro-manoeuvres. The location alone is not enough
  /// either when the route goes twice through the same junction. So every pass
  /// near the location is a candidate, and the ordered combination whose gaps
  /// best fit the announced distances wins.
  private func place(_ maneuvers: [RouteManeuver]) -> [Double?] {
    struct Option {
      let along: Double
      let cost: Double
      /// Position of the previous choice in `options`.
      let from: Int?
      let maneuver: Int
    }
    var options = [Option(along: 0, cost: 0, from: nil, maneuver: -1)]
    var previous = [0]
    var announced = 0.0

    for (index, maneuver) in maneuvers.enumerated() {
      announced += max(0, maneuver.distanceMeters)
      let places: [Double]
      if maneuver.type == .depart && index == 0 {
        places = [0]
      } else if maneuver.type == .arrive {
        places = [total]
      } else {
        places = passes(near: maneuver.location)
      }
      var next: [Int] = []
      for along in places {
        var best: Option?
        for from in previous where options[from].along <= along + 1 {
          let cost = options[from].cost + abs(along - options[from].along - announced)
          if best.map({ cost < $0.cost }) ?? true {
            best = Option(along: along, cost: cost, from: from, maneuver: index)
          }
        }
        if let best {
          next.append(options.count)
          options.append(best)
        }
      }
      // Cut off with the trimmed ends: skip it, its distance goes to the next one.
      if next.isEmpty { continue }
      previous = next
      announced = 0
    }

    var positions = [Double?](repeating: nil, count: maneuvers.count)
    var chosen = previous.dropFirst().reduce(previous[0]) { best, candidate in
      options[candidate].cost < options[best].cost ? candidate : best
    }
    while options[chosen].maneuver >= 0 {
      positions[options[chosen].maneuver] = options[chosen].along
      guard let from = options[chosen].from else { break }
      chosen = from
    }
    return positions
  }

  /// Distances along the leg at which the line passes through `location`.
  private func passes(near location: LatLng) -> [Double] {
    guard location.isValid else { return [] }
    // Manoeuvres normally sit on a vertex; the wider search is for approximate ones.
    for tolerance in [5.0, 30.0] {
      let margin = tolerance / 100_000
      var found: [Double] = []
      var current: Match?
      for i in 0..<points.count - 1 {
        let a = points[i].latitude
        let b = points[i + 1].latitude
        let nearby =
          location.latitude >= min(a, b) - margin && location.latitude <= max(a, b) + margin
        let match = nearby ? project(i, location, from: 0, to: total) : nil
        if let match, match.lateral <= tolerance {
          // A U-turn passes twice on consecutive segments: two distinct passes.
          if let known = current, match.along - known.along > 2 * tolerance {
            found.append(known.along)
            current = match
          } else if current.map({ match.lateral < $0.lateral }) ?? true {
            current = match
          }
        } else if let known = current {
          found.append(known.along)
          current = nil
        }
      }
      if let current { found.append(current.along) }
      // Clamped to an end = beyond the line, i.e. trimmed off by the API.
      let inside = tolerance == 5 ? found : found.filter { $0 > 0 && $0 < total }
      if !inside.isEmpty { return inside }
    }
    return []
  }

  /// Planned time along the leg. Step durations give the shape (a paved avenue
  /// is faster than a dirt street), the route duration gives the total: the API
  /// rounds each step up to 10 s, so their sum overshoots.
  private func buildTimeline(_ maneuvers: [RouteManeuver], _ positions: [Double?]) -> [Moment] {
    let duration = max(0, route.durationSeconds)
    var moments = [Moment(along: 0, seconds: 0)]
    func push(_ along: Double, _ weight: Double) {
      let last = moments[moments.count - 1]
      let length = along - last.along
      if length <= 0 { return }
      let seconds = weight > 0 ? weight : length / total * duration
      moments.append(Moment(along: along, seconds: last.seconds + seconds))
    }

    var carried = 0.0
    for (maneuver, along) in zip(maneuvers, positions) {
      carried += max(0, maneuver.durationSeconds)
      guard let along else { continue }
      push(along, carried)
      carried = 0
    }
    push(total, 0)

    let sum = moments[moments.count - 1].seconds
    let scale = sum > 0 ? duration / sum : 0
    return moments.map { Moment(along: $0.along, seconds: $0.seconds * scale) }
  }
}

/// Positions along a line, to try a navigation without moving:
///
/// ```swift
/// let drive = try RouteDrive(route.geometry.points)
/// let (point, heading) = drive.at(meters: 120)
/// session.updatePosition(point, heading: heading, speed: 10)
/// ```
public struct RouteDrive: Sendable {
  private let line: RouteLine

  /// Throws when `points` holds less than two positions.
  public init(_ points: [LatLng]) throws {
    line = try RouteLine(
      Route(
        distanceMeters: 0, durationSeconds: 0, geometry: GeoLineString(points: points), legs: []))
  }

  public var lengthMeters: Double { line.total }

  /// Where a vehicle is after `meters`, and the way it faces in degrees.
  public func at(meters: Double) -> (point: LatLng, heading: Double) {
    (line.point(at: meters), line.heading(at: meters))
  }
}
