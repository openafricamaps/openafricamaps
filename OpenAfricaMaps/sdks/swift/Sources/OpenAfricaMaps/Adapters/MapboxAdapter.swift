import Foundation

/// Answers with the JSON of the Mapbox web services. As there, positions in the
/// answers are `[longitude, latitude]`; the ones you give are `LatLng`.
public struct MapboxAdapter: Sendable {
  public enum Profile: String, Sendable {
    case driving
    case drivingTraffic = "driving-traffic"
    case walking, cycling

    var mode: TransportMode {
      switch self {
      case .driving, .drivingTraffic: .driving
      case .walking: .walking
      case .cycling: .cycling
      }
    }
  }

  public let client: OamClient

  public init(client: OamClient) {
    self.client = client
  }

  public func forwardGeocode(
    query: String, country: String? = nil, proximity: LatLng? = nil, language: String? = nil,
    limit: Int? = nil
  ) async throws -> OamJSON {
    let found = try await client.geocode(
      q: query, country: country, lang: baseLanguage(language), at: proximity, limit: limit
    ).data
    return collection(
      found.compactMap { item in
        guard let location = item.location else { return nil }
        return [
          "type": "Feature",
          "place_name": .string(item.label),
          "text": .string(item.name),
          "center": geoJSONPoint(location),
          "geometry": ["type": "Point", "coordinates": geoJSONPoint(location)],
          "properties": .fields([
            "source": .string(item.source),
            "plus_code": item.type == "plus_code" ? .string(item.name) : nil,
          ]),
        ]
      })
  }

  public func reverseGeocode(_ at: LatLng, language: String? = nil) async throws -> OamJSON {
    let place = try await client.reverse(at, lang: baseLanguage(language)).data
    return collection([
      [
        "type": "Feature",
        "place_name": .string(place.humanAddress),
        "center": geoJSONPoint(at),
        "geometry": ["type": "Point", "coordinates": geoJSONPoint(at)],
        "properties": ["resolution": .string(place.resolution)],
      ]
    ])
  }

  /// `language` adds the instructions of the steps; only between two points and
  /// without `alternatives`: the API writes no text otherwise.
  ///
  /// Throws `NavigationError` with less than two waypoints.
  public func getDirections(
    waypoints: [LatLng], profile: Profile = .driving, alternatives: Bool = false,
    language: String? = nil
  ) async throws -> OamJSON {
    guard let from = waypoints.first, let to = waypoints.last, waypoints.count > 1 else {
      throw NavigationError(.invalidRoute, "A route needs two waypoints at least.")
    }
    let routes: [Route]
    if let lang = baseLanguage(language), waypoints.count == 2, !alternatives {
      routes = try await client.navigation(from: from, to: to, mode: profile.mode, lang: lang)
        .data.routes
    } else {
      routes = try await client.directions(
        from: from, to: to, via: Array(waypoints.dropFirst().dropLast()), mode: profile.mode,
        alternatives: alternatives ? true : nil
      ).data.routes
    }
    return [
      "code": "Ok",
      "routes": .array(
        routes.map { route in
          var fields = line(route)
          fields["legs"] = .array(route.legs.map(leg))
          return .object(fields)
        }),
    ]
  }

  public func getIsochrone(
    coordinates: LatLng, contoursMinutes: [Int], profile: Profile = .driving
  ) async throws -> OamJSON {
    let zones = try await client.isochrone(
      center: coordinates, contours: contoursMinutes, mode: profile.mode
    ).data.features
    return collection(
      zones.compactMap { zone in
        guard let geometry = zone.geometry else { return nil }
        return [
          "type": "Feature",
          "properties": ["contour": .number(zone.properties.minutes)],
          "geometry": geometry.json,
        ]
      })
  }

  /// Seconds and metres between every pair. `sources` and `destinations` are
  /// positions in `coordinates`; all of them when nil.
  public func getMatrix(
    coordinates: [LatLng], sources: [Int]? = nil, destinations: [Int]? = nil,
    profile: Profile = .driving
  ) async throws -> OamJSON {
    func pick(_ indexes: [Int]?) -> [LatLng] {
      indexes?.filter(coordinates.indices.contains).map { coordinates[$0] } ?? coordinates
    }
    let matrix = try await client.matrix(
      origins: pick(sources), destinations: pick(destinations), mode: profile.mode
    ).data
    func table(_ rows: [[Double?]]) -> OamJSON {
      .array(rows.map { .array($0.map { $0.map(OamJSON.number) ?? .null }) })
    }
    return [
      "code": "Ok", "durations": table(matrix.durations), "distances": table(matrix.distances),
    ]
  }

  /// Best order of the stops.
  public func getOptimization(
    waypoints: [LatLng], profile: Profile = .driving, roundtrip: Bool? = nil
  ) async throws -> OamJSON {
    let trip = try await client.optimize(
      waypoints: waypoints, mode: profile.mode, roundtrip: roundtrip
    ).data
    return [
      "code": "Ok",
      "waypoints": .array(
        trip.waypoints.map { stop in
          [
            "waypoint_index": .int(stop.tripIndex),
            "name": .string(stop.name ?? ""),
            "location": geoJSONPoint(stop.location),
          ]
        }),
      "trips": [.object(line(trip.route))],
    ]
  }
}

private func collection(_ features: [OamJSON]) -> OamJSON {
  ["type": "FeatureCollection", "features": .array(features)]
}

private func line(_ route: Route) -> [String: OamJSON] {
  [
    "distance": .number(route.distanceMeters),
    "duration": .number(route.durationSeconds),
    "geometry": route.geometry.json,
  ]
}

private func leg(_ leg: RouteLeg) -> OamJSON {
  [
    "distance": .number(leg.distanceMeters),
    "duration": .number(leg.durationSeconds),
    "steps": .array(
      leg.maneuvers.map { step in
        [
          "distance": .number(step.distanceMeters),
          "duration": .number(step.durationSeconds),
          "name": .string(step.streetName ?? ""),
          "maneuver": .fields([
            "type": .string(step.type.rawValue),
            "modifier": step.modifier.map { .string($0.rawValue) },
            "instruction": step.instruction.map(OamJSON.string),
            "location": geoJSONPoint(step.location),
          ]),
        ]
      }),
  ]
}
