import Foundation

public struct ManeuverLandmark: Codable, Hashable, Sendable {
  public let id: String
  public let name: String
  public let category: String?
  public let distanceMeters: Double
  public let position: LandmarkPosition
}

public struct RouteManeuver: Codable, Hashable, Sendable {
  /// A second turn, too close to the first to be announced on its own.
  public struct Secondary: Codable, Hashable, Sendable {
    public let type: ManeuverType
    public let modifier: ManeuverModifier?
    public let streetName: String?
  }

  public struct Lane: Codable, Hashable, Sendable {
    public let indications: [String]
    /// Whether this lane leads where the route goes.
    public let valid: Bool
  }

  public struct Intersection: Codable, Hashable, Sendable {
    public let location: LatLng
    public let bearings: [Double]
    public let lanes: [Lane]?
  }

  public let type: ManeuverType
  public let modifier: ManeuverModifier?
  /// Roundabout exit number, from 1.
  public let exit: Int?
  public let streetName: String?
  /// From the previous manoeuvre to this one.
  public let distanceMeters: Double
  public let durationSeconds: Double
  public let location: LatLng
  /// Set by `navigation()` only.
  public let instruction: String?
  public let voiceInstruction: String?
  /// Set by `navigation()` on turns without a street name, when one is known.
  public let landmark: ManeuverLandmark?
  public let importance: ManeuverImportance?
  public let secondary: Secondary?
  /// Headings in degrees (0 = north), nil when unknown.
  public let bearingBefore: Double?
  public let bearingAfter: Double?
  /// Junctions met from this manoeuvre to the next one.
  public let intersections: [Intersection]?
}

public struct RouteLeg: Codable, Hashable, Sendable {
  public let distanceMeters: Double
  public let durationSeconds: Double
  public let maneuvers: [RouteManeuver]
}

public struct Route: Codable, Hashable, Sendable {
  public let distanceMeters: Double
  public let durationSeconds: Double
  /// `geometry.points` is the line to draw, latitude first.
  public let geometry: GeoLineString
  public let legs: [RouteLeg]
}

public struct DirectionsResult: Codable, Hashable, Sendable {
  /// Best one first.
  public let routes: [Route]
  public let engine: String?
  /// Language of the instructions, set by `navigation()`.
  public let language: String?
}

public struct EtaResult: Codable, Hashable, Sendable {
  public let mode: TransportMode
  public let distanceMeters: Double
  public let durationSeconds: Double
  public let departAt: Date
  public let arriveAt: Date
  public let trafficAware: Bool
  public let engine: String?
}

public struct MatrixResult: Codable, Hashable, Sendable {
  public let mode: TransportMode?
  public let origins: [LatLng]
  /// The origins again when no destination was given.
  public let destinations: [LatLng]
  /// `durations[i][j]`: seconds from origin i to destination j; nil without a road.
  public let durations: [[Double?]]
  /// Same indices, in metres.
  public let distances: [[Double?]]
  public let engine: String?
}

/// One GPS point of `mapMatching()`.
public struct TrackPoint: Hashable, Sendable {
  public var location: LatLng
  public var time: Date?
  public var accuracyMeters: Double?

  public init(_ location: LatLng, time: Date? = nil, accuracyMeters: Double? = nil) {
    self.location = location
    self.time = time
    self.accuracyMeters = accuracyMeters
  }
}

public struct MapMatchResult: Codable, Hashable, Sendable {
  public struct Point: Codable, Hashable, Sendable {
    public let location: LatLng
    public let offsetMeters: Double?
    public let streetName: String?
    /// Index of the point sent.
    public let sourceIndex: Int
  }

  public struct Segment: Codable, Hashable, Sendable {
    public let geometry: GeoLineString
    public let distanceMeters: Double
    public let confidence: Double?
  }

  public let points: [Point]
  /// Joins every segment. Draw `segments` to avoid a straight line over a gap.
  public let geometry: GeoLineString?
  /// One entry per continuous stretch: a GPS gap splits the track.
  public let segments: [Segment]
  public let distanceMeters: Double
  public let confidence: Double?
  public let engine: String?
}

public enum OptimizeSource: String, Sendable {
  case any, first
}

public enum OptimizeDestination: String, Sendable {
  case any, last
}

public struct OptimizeResult: Codable, Hashable, Sendable {
  public struct Waypoint: Codable, Hashable, Sendable {
    public let inputIndex: Int
    public let tripIndex: Int
    public let location: LatLng
    public let name: String?
  }

  public let route: Route
  /// Indices of the points sent, in the order to visit them.
  public let waypointOrder: [Int]
  public let waypoints: [Waypoint]
  public let engine: String?
}

/// A driver of `optimizeFleet()`.
public struct FleetVehicle: Encodable, Hashable, Sendable {
  public var id: String
  public var start: LatLng
  /// Back to `start` when nil.
  public var end: LatLng?
  /// The tour ends at its last stop.
  public var openEnd: Bool?
  /// In the unit of `FleetStop.demand`: parcels, kilos…
  public var capacity: Double?
  public var maxStops: Int?
  /// Leaves at this moment; at `departureTime` when nil.
  public var availableFrom: Date?
  public var availableUntil: Date?

  public init(
    id: String, start: LatLng, end: LatLng? = nil, openEnd: Bool? = nil, capacity: Double? = nil,
    maxStops: Int? = nil, availableFrom: Date? = nil, availableUntil: Date? = nil
  ) {
    self.id = id
    self.start = start
    self.end = end
    self.openEnd = openEnd
    self.capacity = capacity
    self.maxStops = maxStops
    self.availableFrom = availableFrom
    self.availableUntil = availableUntil
  }
}

/// A stop of `optimizeFleet()`.
public struct FleetStop: Hashable, Sendable {
  public var id: String
  public var at: LatLng
  public var demand: Double?
  /// Time spent on the spot.
  public var serviceSeconds: Double?
  /// Not served before; the vehicle waits.
  public var notBefore: Date?
  public var notAfter: Date?

  public init(
    id: String, at: LatLng, demand: Double? = nil, serviceSeconds: Double? = nil,
    notBefore: Date? = nil, notAfter: Date? = nil
  ) {
    self.id = id
    self.at = at
    self.demand = demand
    self.serviceSeconds = serviceSeconds
    self.notBefore = notBefore
    self.notAfter = notAfter
  }

  var json: OamJSON {
    .fields([
      "id": .string(id),
      "latitude": .number(at.latitude),
      "longitude": .number(at.longitude),
      "demand": demand.map(OamJSON.number),
      "serviceSeconds": serviceSeconds.map(OamJSON.number),
      "notBefore": notBefore.map { .string(OamCoding.text($0)) },
      "notAfter": notAfter.map { .string(OamCoding.text($0)) },
    ])
  }
}

public struct FleetTour: Codable, Hashable, Sendable {
  public struct Stop: Codable, Hashable, Sendable {
    public let stop: String
    public let arrival: Date
    /// Later than the arrival when the vehicle waits for `notBefore`.
    public let serviceStart: Date
    public let departure: Date
    public let waitingSeconds: Double
  }

  public let vehicle: String
  public let stops: [Stop]
  /// Sum of the `demand` carried.
  public let load: Double
  public let departure: Date
  public let end: Date
  /// From departure to end, waits and time on the spot included.
  public let durationSeconds: Double
  public let travelSeconds: Double
  public let distanceMeters: Double
  /// Nil with `geometry: false`.
  public let geometry: GeoLineString?
}

public struct FleetResult: Codable, Hashable, Sendable {
  public struct Unassigned: Codable, Hashable, Sendable {
    public let stop: String
    public let reason: UnassignedReason
  }

  public struct Totals: Codable, Hashable, Sendable {
    public let distanceMeters: Double
    public let travelSeconds: Double
    public let durationSeconds: Double
  }

  /// Vehicles with at least one stop.
  public let tours: [FleetTour]
  public let unassigned: [Unassigned]
  public let unusedVehicles: [String]
  public let totals: Totals
  public let engine: String?
}

public struct NearestResult: Codable, Hashable, Sendable {
  public struct Point: Codable, Hashable, Sendable {
    public let location: LatLng
    public let distanceMeters: Double
    public let name: String?
  }

  public let points: [Point]
  public let engine: String?
}

/// What can be reached within `properties.minutes`.
public struct IsochroneFeature: Codable, Hashable, Sendable {
  public struct Properties: Codable, Hashable, Sendable {
    public let minutes: Double
    public let mode: TransportMode?
    public let reachable: Bool
  }

  public let properties: Properties
  /// Nil when nothing can be reached.
  public let geometry: GeoPolygon?
}

public struct IsochroneResult: Codable, Hashable, Sendable {
  public let features: [IsochroneFeature]
}
