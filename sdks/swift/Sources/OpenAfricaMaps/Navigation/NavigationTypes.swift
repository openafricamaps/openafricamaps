import Foundation

public enum NavigationStatus: String, Sendable {
  case idle, starting, navigating, arrived, stopped
}

public struct NavigationError: Error, LocalizedError, Sendable {
  public enum Code: String, Sendable {
    /// `start()` was called while a trip is already running.
    case alreadyStarted = "ALREADY_STARTED"
    /// A coordinate is unusable.
    case invalidPosition = "INVALID_POSITION"
    /// A fix implied an impossible speed and was ignored.
    case gpsJump = "GPS_JUMP"
    /// The API answered without a usable route.
    case invalidRoute = "INVALID_ROUTE"
    /// The reroute request failed; the previous route is kept. See `cause`.
    case rerouteFailed = "REROUTE_FAILED"
  }

  public let code: Code
  public let message: String
  public let cause: (any Error)?

  init(_ code: Code, _ message: String, cause: (any Error)? = nil) {
    self.code = code
    self.message = message
    self.cause = cause
  }

  public var errorDescription: String? { message }
}

public struct NavigationOptions: Hashable, Sendable {
  public var mode: TransportMode?
  public var lang: String?
  public var avoid: [AvoidFeature] = []
  /// Request a new route automatically once off route.
  public var autoReroute = true
  /// Distance to the route beyond which a fix counts as off route.
  public var offRouteThresholdMeters = 45.0
  /// Seconds the vehicle must stay off route before it is reported.
  public var offRouteWindow: TimeInterval = 5
  /// Seconds between two automatic reroutes at least, also after a failure.
  public var rerouteCooldown: TimeInterval = 10
  /// Seconds after which an unanswered reroute no longer blocks the next one.
  public var rerouteTimeout: TimeInterval = 20
  /// Distance at which a stop counts as reached.
  public var arrivalRadiusMeters = 25.0
  /// Distances of the three announcements of a manoeuvre.
  public var farMeters = 200.0
  public var nearMeters = 50.0
  public var nowMeters = 15.0
  /// Metres per second. Fixes implying more are treated as GPS jumps.
  public var maxSpeed = 60.0

  public init(mode: TransportMode? = nil, lang: String? = nil, avoid: [AvoidFeature] = []) {
    self.mode = mode
    self.lang = lang
    self.avoid = avoid
  }
}

public enum AnnouncementStage: String, CaseIterable, Sendable {
  case far, near, now
}

public struct NavigationAnnouncement: Hashable, Sendable {
  public let stage: AnnouncementStage
  public let maneuver: RouteManeuver
  /// Real distance left to the manoeuvre, rounded to the metre.
  public let distanceMeters: Int
  /// What to say, without any distance. Nil when the sentence of the API would
  /// be wrong at this distance: before the arrival ("you have arrived"), or when
  /// the route has no instruction text.
  public let text: String?
}

public struct NavigationStop: Hashable, Sendable {
  /// Index in the waypoints; their number for the destination.
  public let index: Int
  public let isDestination: Bool
  public let location: LatLng
  public let distanceMeters: Double
  public let durationSeconds: Double
}

public struct NavigationState: Hashable, Sendable {
  public var status: NavigationStatus
  /// Last accepted GPS position.
  public var position: LatLng?
  /// Position projected on the route; stays at the last known point when off route.
  public var snappedPosition: LatLng?
  public var distanceFromRouteMeters: Double?
  public var isOffRoute = false
  public var isRerouting = false
  /// To the final destination, remaining waypoints included.
  public var remainingDistanceMeters = 0.0
  public var remainingDurationSeconds = 0.0
  /// Estimated time of arrival.
  public var eta: Date?
  public var nextStop: NavigationStop?
  public var nextManeuver: RouteManeuver?
  public var distanceToNextManeuverMeters: Double?
}

public enum NavigationEvent: Sendable {
  /// After every accepted fix and every route change.
  case progress(NavigationState)
  /// Something to say to the driver.
  case announcement(NavigationAnnouncement)
  /// The next manoeuvre changed.
  case maneuver(RouteManeuver?, distanceMeters: Int?)
  /// Once per departure from the route.
  case offRoute(NavigationState)
  case rerouting(NavigationState)
  case rerouted(Route, NavigationState)
  case waypoint(index: Int, location: LatLng)
  case arrival(NavigationState)
  /// The session keeps running.
  case error(NavigationError)
}
