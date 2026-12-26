import Foundation

/// Answers with the JSON of the Google Maps web services, for an app that
/// already reads it: replace the HTTP call, keep the rest.
///
/// ```swift
/// let google = GoogleMapsAdapter(client: oam)
/// let json = try await google.directions(origin: from, destination: to)
/// let line = json["routes"][0]["overview_polyline"]["points"].string
/// let mine = try json.decode(MyGoogleDirections.self)
/// ```
public struct GoogleMapsAdapter: Sendable {
  public enum TravelMode: String, Sendable {
    case driving, walking, bicycling
    /// Google calls it TWO_WHEELER.
    case motorcycle

    var mode: TransportMode {
      switch self {
      case .driving: .driving
      case .walking: .walking
      case .bicycling: .cycling
      case .motorcycle: .motorcycle
      }
    }
  }

  public let client: OamClient

  public init(client: OamClient) {
    self.client = client
  }

  public func geocode(
    address: String, region: String? = nil, language: String? = nil
  ) async throws -> OamJSON {
    let found = try await client.geocode(
      q: address, country: region, lang: baseLanguage(language)
    ).data
    return results(
      found.compactMap { item in
        guard let location = item.location else { return nil }
        return .fields([
          "formatted_address": .string(item.label),
          "place_id": item.id.map(OamJSON.string),
          "geometry": ["location": googlePoint(location)],
          "plus_code": item.type == "plus_code" ? ["global_code": .string(item.name)] : nil,
        ])
      })
  }

  public func reverseGeocode(latlng: LatLng, language: String? = nil) async throws -> OamJSON {
    let place = try await client.reverse(latlng, lang: baseLanguage(language)).data
    return results([
      [
        "formatted_address": .string(place.humanAddress),
        "geometry": ["location": googlePoint(latlng)],
        "plus_code": ["global_code": .string(place.plusCode.global)],
      ]
    ])
  }

  /// Suggestions while typing, as Places Autocomplete returns them.
  public func placeAutocomplete(
    input: String, location: LatLng? = nil, region: String? = nil, language: String? = nil
  ) async throws -> OamJSON {
    let found = try await client.autocomplete(
      q: input, country: region, lang: baseLanguage(language), at: location
    ).data
    return [
      "status": status(found.isEmpty),
      "predictions": .array(
        found.map { item in
          .fields([
            "description": .string(item.label),
            "place_id": item.id.map(OamJSON.string),
            "matched_substrings": .array(
              (item.matchedSubstrings ?? []).map {
                ["offset": .int($0.offset), "length": .int($0.length)]
              }),
            "structured_formatting": [
              "main_text": .string(item.name),
              "secondary_text": .string(item.detail ?? ""),
            ],
          ])
        }),
    ]
  }

  /// `type` is a category of `OamClient.categories()`, e.g. `pharmacie`.
  public func nearbySearch(
    location: LatLng, radius: Int? = nil, type: String? = nil, keyword: String? = nil,
    openNow: Bool? = nil
  ) async throws -> OamJSON {
    let found = try await client.places(
      q: keyword, category: type, near: location, radiusMeters: radius, openNow: openNow
    ).data
    return results(found.map { .object(fields(of: $0)) })
  }

  public func placeDetails(placeId: String) async throws -> OamJSON {
    let place = try await client.place(placeId).data
    var result = fields(of: place)
    result["formatted_phone_number"] = place.contact?.phone.map(OamJSON.string)
    result["website"] = place.contact?.website.map(OamJSON.string)
    return ["status": "OK", "result": .object(result)]
  }

  /// Shape of the Google Address Validation API, reduced to what is known.
  public func validateAddress(
    addressLines: [String], regionCode: String? = nil
  ) async throws -> OamJSON {
    let found = try await client.validateAddress(
      address: addressLines.joined(separator: ", "), country: regionCode
    ).data
    func has(_ status: AddressPartStatus) -> Bool { found.parts.contains { $0.status == status } }
    return [
      "result": .fields([
        "verdict": [
          "addressComplete": .bool(found.verdict == .confirmed),
          "hasUnconfirmedComponents": .bool(has(.notFound) || has(.ambiguous)),
          "hasReplacedComponents": .bool(has(.corrected)),
        ],
        "address": ["formattedAddress": found.suggestedAddress.map(OamJSON.string) ?? .null],
        "geocode": found.location.map { location in
          .fields([
            "location": location.json,
            "plusCode": found.place.map { ["globalCode": .string($0.plusCode.global)] },
          ])
        },
      ])
    ]
  }

  /// Summer time is included in `rawOffset`: it is not told apart.
  public func timezone(
    location: LatLng, timestamp: Date? = nil, language: String? = nil
  ) async throws -> OamJSON {
    let zone = try await client.timeZone(
      location, time: timestamp, lang: baseLanguage(language)
    ).data
    return [
      "status": "OK",
      "timeZoneId": .string(zone.timeZone),
      "timeZoneName": .string(zone.name),
      "rawOffset": .int(zone.utcOffsetMinutes * 60),
      "dstOffset": 0,
    ]
  }

  public func directions(
    origin: LatLng, destination: LatLng, mode: TravelMode = .driving, language: String? = nil
  ) async throws -> OamJSON {
    let answer = try await client.navigation(
      from: origin, to: destination, mode: mode.mode, lang: baseLanguage(language))
    // Says when a motorcycle route was computed for a car.
    let warnings = answer.meta.modeFallback.map { [OamJSON.string($0.message)] } ?? []
    return [
      "status": status(answer.data.routes.isEmpty),
      "routes": .array(
        answer.data.routes.map { route in
          [
            "warnings": .array(warnings),
            "legs": .array(route.legs.map(leg)),
            "overview_polyline": ["points": .string(encodePolyline(route.geometry.points))],
          ]
        }),
    ]
  }

  public func distanceMatrix(
    origins: [LatLng], destinations: [LatLng], mode: TravelMode = .driving
  ) async throws -> OamJSON {
    let matrix = try await client.matrix(
      origins: origins, destinations: destinations, mode: mode.mode
    ).data
    let rows = zip(matrix.durations, matrix.distances).map { durations, distances in
      let elements = zip(durations, distances).map { seconds, meters in
        OamJSON.fields([
          "status": seconds == nil ? "ZERO_RESULTS" : "OK",
          "duration": seconds.map(duration),
          "distance": meters.map(distance),
        ])
      }
      return ["elements": .array(elements)] as OamJSON
    }
    return ["status": "OK", "rows": .array(rows)]
  }

  /// Address of a map picture. Holds the API key: do not share it.
  public func staticMapUrl(
    center: LatLng, zoom: Double? = nil, size: String? = nil, markers: [String] = []
  ) -> URL {
    client.staticMapUrl(center: center, zoom: zoom, size: size, format: .png, markers: markers)
  }

  private func leg(_ leg: RouteLeg) -> OamJSON {
    [
      "distance": distance(leg.distanceMeters),
      "duration": duration(leg.durationSeconds),
      "steps": .array(
        leg.maneuvers.map { step in
          [
            "html_instructions": .string(step.instruction ?? step.type.rawValue),
            "distance": distance(step.distanceMeters),
            "duration": duration(step.durationSeconds),
            "start_location": googlePoint(step.location),
          ]
        }),
    ]
  }

  private func fields(of place: Place) -> [String: OamJSON] {
    var fields: [String: OamJSON] = [
      "place_id": .string(place.id),
      "name": .string(place.name),
      "types": .array(place.category.map { [.string($0.slug)] } ?? []),
      "geometry": ["location": googlePoint(place.location)],
    ]
    fields["vicinity"] = (place.address ?? place.geo?.locality?.name).map(OamJSON.string)
    fields["opening_hours"] = place.isOpenNow.map { ["open_now": .bool($0)] }
    return fields
  }
}

private func status(_ isEmpty: Bool) -> OamJSON { isEmpty ? "ZERO_RESULTS" : "OK" }

private func results(_ results: [OamJSON]) -> OamJSON {
  ["status": status(results.isEmpty), "results": .array(results)]
}

private func distance(_ meters: Double) -> OamJSON {
  ["value": .number(meters.rounded()), "text": .string("\(kilometers(meters)) km")]
}

private func duration(_ seconds: Double) -> OamJSON {
  ["value": .number(seconds.rounded()), "text": .string("\(Int((seconds / 60).rounded())) mins")]
}

/// The compressed text Google uses for a line, at 5 decimals.
public func encodePolyline(_ points: [LatLng]) -> String {
  var text = ""
  func write(_ change: Int) {
    var value = change < 0 ? ~(change << 1) : change << 1
    while value >= 0x20 {
      text.unicodeScalars.append(Unicode.Scalar(UInt8((0x20 | (value & 0x1f)) + 63)))
      value >>= 5
    }
    text.unicodeScalars.append(Unicode.Scalar(UInt8(value + 63)))
  }

  var latitude = 0
  var longitude = 0
  for point in points where point.isValid {
    let (lat, lng) = (
      Int((point.latitude * 1e5).rounded()), Int((point.longitude * 1e5).rounded())
    )
    write(lat - latitude)
    write(lng - longitude)
    (latitude, longitude) = (lat, lng)
  }
  return text
}
