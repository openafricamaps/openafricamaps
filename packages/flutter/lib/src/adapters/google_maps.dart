import '../client.dart';
import '../models.dart';

/// Answers with the JSON of the Google Maps web services, for an app that
/// already reads it: replace the HTTP call, keep the rest.
///
/// ```dart
/// final google = GoogleMapsAdapter(oam);
/// final json = await google.directions(origin: from, destination: to);
/// final line = json['routes'][0]['overview_polyline']['points'];
/// ```
class GoogleMapsAdapter {
  const GoogleMapsAdapter(this.client);

  final OamClient client;

  Future<Map<String, dynamic>> geocode({
    required String address,
    String? region,
    String? language,
  }) async {
    final found = (await client.geocode(
      address,
      country: region,
      lang: _language(language),
    )).data;
    return _results([
      for (final item in found)
        if (item.location case final point?)
          {
            'formatted_address': item.label,
            'place_id': item.id,
            'geometry': {'location': _point(point)},
            if (item.type == 'plus_code')
              'plus_code': {'global_code': item.name},
          },
    ]);
  }

  Future<Map<String, dynamic>> reverseGeocode(
    GeoPoint latlng, {
    String? language,
  }) async {
    final place = (await client.reverse(
      latlng,
      lang: _language(language),
    )).data;
    return _results([
      {
        'formatted_address': place.humanAddress,
        'geometry': {'location': _point(latlng)},
        'plus_code': {'global_code': place.plusCode.global},
      },
    ]);
  }

  /// Suggestions while typing, as Places Autocomplete returns them.
  Future<Map<String, dynamic>> placeAutocomplete({
    required String input,
    GeoPoint? location,
    String? region,
    String? language,
  }) async {
    final found = (await client.autocomplete(
      input,
      country: region,
      near: location,
      lang: _language(language),
    )).data;
    return {
      'status': _status(found),
      'predictions': [
        for (final item in found)
          {
            'description': item.label,
            'place_id': item.id,
            'matched_substrings': [
              for (final match in item.matchedSubstrings)
                {'offset': match.offset, 'length': match.length},
            ],
            'structured_formatting': {
              'main_text': item.name,
              'secondary_text': item.label
                  .substring(
                    item.label.startsWith(item.name) ? item.name.length : 0,
                  )
                  .replaceFirst(RegExp(r'^[,\s]+'), ''),
            },
          },
      ],
    };
  }

  /// [type] is a category of `OamClient.categories()`, e.g. `pharmacie`.
  Future<Map<String, dynamic>> nearbySearch({
    required GeoPoint location,
    int? radius,
    String? type,
    String? keyword,
    bool? openNow,
  }) async {
    final found = await client.places(
      near: location,
      radiusMeters: radius,
      category: type,
      query: keyword,
      openNow: openNow,
    );
    return _results([for (final place in found.data) _place(place)]);
  }

  Future<Map<String, dynamic>> placeDetails(String placeId) async {
    final place = (await client.place(placeId)).data;
    return {
      'status': 'OK',
      'result': {
        ..._place(place),
        'formatted_phone_number': ?place.phone,
        'website': ?place.website,
      },
    };
  }

  /// Shape of the Google Address Validation API, reduced to what is known.
  Future<Map<String, dynamic>> validateAddress(
    List<String> addressLines, {
    String? regionCode,
  }) async {
    final result = (await client.validateAddress(
      addressLines.join(', '),
      country: regionCode,
    )).data;
    bool has(String status) =>
        result.parts.any((part) => part.status == status);
    return {
      'result': {
        'verdict': {
          'addressComplete': result.verdict == 'CONFIRMED',
          'hasUnconfirmedComponents': has('NOT_FOUND') || has('AMBIGUOUS'),
          'hasReplacedComponents': has('CORRECTED'),
        },
        'address': {'formattedAddress': result.suggestedAddress},
        if (result.location case final point?)
          'geocode': {
            'location': point.toJson(),
            'plusCode': {'globalCode': result.place?.plusCode.global},
          },
      },
    };
  }

  /// Summer time is included in `rawOffset`: it is not told apart.
  Future<Map<String, dynamic>> timezone(
    GeoPoint location, {
    DateTime? timestamp,
    String? language,
  }) async {
    final zone = (await client.timeZone(
      location,
      time: timestamp,
      lang: _language(language),
    )).data;
    return {
      'status': 'OK',
      'timeZoneId': zone.timeZone,
      'timeZoneName': zone.name,
      'rawOffset': zone.utcOffset.inSeconds,
      'dstOffset': 0,
    };
  }

  /// [mode]: `driving`, `walking`, `bicycling`, or `motorcycle`, which Google
  /// calls TWO_WHEELER.
  Future<Map<String, dynamic>> directions({
    required GeoPoint origin,
    required GeoPoint destination,
    String mode = 'driving',
    String? language,
  }) async {
    final answer = await client.navigation(
      from: origin,
      to: destination,
      mode: _mode(mode),
      lang: _language(language),
    );
    return {
      'status': _status(answer.data.routes),
      'routes': [
        for (final route in answer.data.routes)
          {
            // Says when a motorcycle route was computed for a car.
            'warnings': [?answer.meta.modeFallback?.message],
            'legs': [
              for (final leg in route.legs)
                {
                  'distance': _distance(leg.distanceMeters),
                  'duration': _duration(leg.durationSeconds),
                  'steps': [
                    for (final step in leg.maneuvers)
                      {
                        'html_instructions': step.instruction ?? step.type.name,
                        'distance': _distance(step.distanceMeters),
                        'duration': _duration(step.durationSeconds),
                        if (step.location case final point?)
                          'start_location': _point(point),
                      },
                  ],
                },
            ],
            'overview_polyline': {'points': encodePolyline(route.points)},
          },
      ],
    };
  }

  Future<Map<String, dynamic>> distanceMatrix({
    required List<GeoPoint> origins,
    required List<GeoPoint> destinations,
    String mode = 'driving',
  }) async {
    final matrix = (await client.matrix(
      origins: origins,
      destinations: destinations,
      mode: _mode(mode),
    )).data;
    return {
      'status': 'OK',
      'rows': [
        for (final (i, row) in matrix.durations.indexed)
          {
            'elements': [
              for (final (j, seconds) in row.indexed)
                {
                  'status': seconds == null ? 'ZERO_RESULTS' : 'OK',
                  if (seconds != null) 'duration': _duration(seconds),
                  if (matrix.distances[i][j] case final meters?)
                    'distance': _distance(meters),
                },
            ],
          },
      ],
    };
  }

  String staticMapUrl({
    required GeoPoint center,
    double? zoom,
    int width = 600,
    int height = 400,
    List<GeoPoint> markers = const [],
  }) => client.staticMapUrl(
    center: center,
    zoom: zoom,
    width: width,
    height: height,
    markers: markers,
  );
}

/// The compressed text Google uses for a line, at 5 decimals.
String encodePolyline(List<GeoPoint> points) {
  final text = StringBuffer();
  var latitude = 0;
  var longitude = 0;
  void write(int change) {
    var value = change < 0 ? ~(change << 1) : change << 1;
    while (value >= 0x20) {
      text.writeCharCode((0x20 | (value & 0x1f)) + 63);
      value >>= 5;
    }
    text.writeCharCode(value + 63);
  }

  for (final point in points) {
    final lat = (point.latitude * 1e5).round();
    final lng = (point.longitude * 1e5).round();
    write(lat - latitude);
    write(lng - longitude);
    (latitude, longitude) = (lat, lng);
  }
  return text.toString();
}

/// "pt-BR" → "pt": the API takes languages without a region.
String? _language(String? value) => value?.split(RegExp('[-_]')).first;

String _status(List<Object?> found) => found.isEmpty ? 'ZERO_RESULTS' : 'OK';

Map<String, dynamic> _results(List<Map<String, dynamic>> results) => {
  'status': _status(results),
  'results': results,
};

Map<String, dynamic> _point(GeoPoint point) => {
  'lat': point.latitude,
  'lng': point.longitude,
};

Map<String, dynamic> _distance(double meters) => {
  'value': meters.round(),
  'text': '${(meters / 1000).toStringAsFixed(1)} km',
};

Map<String, dynamic> _duration(double seconds) => {
  'value': seconds.round(),
  'text': '${(seconds / 60).round()} mins',
};

Map<String, dynamic> _place(Place place) => {
  'place_id': place.id,
  'name': place.name,
  'vicinity': ?(place.address ?? place.locality?.name),
  'types': [?place.category?.slug],
  'geometry': {'location': _point(place.location)},
  if (place.isOpenNow case final open?) 'opening_hours': {'open_now': open},
};

TransportMode _mode(String mode) => switch (mode.toLowerCase()) {
  'walking' || 'walk' => TransportMode.walking,
  'bicycling' || 'bicycle' => TransportMode.cycling,
  'motorcycle' || 'two_wheeler' => TransportMode.motorcycle,
  _ => TransportMode.driving,
};
