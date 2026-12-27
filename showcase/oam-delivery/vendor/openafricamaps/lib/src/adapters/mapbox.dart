import '../client.dart';
import '../models.dart';

/// Answers with the JSON of the Mapbox web services. As there, positions in
/// the answers are `[longitude, latitude]`; the ones you give are [GeoPoint]s.
class MapboxAdapter {
  const MapboxAdapter(this.client);

  final OamClient client;

  Future<Map<String, dynamic>> forwardGeocode(
    String query, {
    String? country,
    GeoPoint? proximity,
    String? language,
    int? limit,
  }) async {
    final found = (await client.geocode(
      query,
      country: country,
      near: proximity,
      lang: _language(language),
      limit: limit,
    )).data;
    return _collection([
      for (final item in found)
        if (item.location case final point?)
          {
            'type': 'Feature',
            'place_name': item.label,
            'text': item.name,
            'center': pointToGeoJson(point),
            'geometry': _pointGeometry(point),
            'properties': {
              'source': item.source,
              if (item.type == 'plus_code') 'plus_code': item.name,
            },
          },
    ]);
  }

  Future<Map<String, dynamic>> reverseGeocode(
    GeoPoint at, {
    String? language,
  }) async {
    final place = (await client.reverse(at, lang: _language(language))).data;
    return _collection([
      {
        'type': 'Feature',
        'place_name': place.humanAddress,
        'center': pointToGeoJson(at),
        'geometry': _pointGeometry(at),
        'properties': {'resolution': place.resolution},
      },
    ]);
  }

  /// [profile]: `driving`, `driving-traffic`, `walking` or `cycling`.
  /// [language] adds the instructions of the steps; only between two points and
  /// without [alternatives].
  Future<Map<String, dynamic>> getDirections(
    List<GeoPoint> waypoints, {
    String profile = 'driving',
    bool alternatives = false,
    String? language,
  }) async {
    final spoken = language != null && waypoints.length == 2 && !alternatives;
    final answer = spoken
        ? await client.navigation(
            from: waypoints.first,
            to: waypoints.last,
            mode: _mode(profile),
            lang: _language(language),
          )
        : await client.directions(
            from: waypoints.first,
            to: waypoints.last,
            via: waypoints.sublist(1, waypoints.length - 1),
            mode: _mode(profile),
            alternatives: alternatives ? true : null,
          );
    return {
      'code': 'Ok',
      'routes': [
        for (final route in answer.data.routes)
          {
            ..._line(route),
            'legs': [
              for (final leg in route.legs)
                {
                  'distance': leg.distanceMeters,
                  'duration': leg.durationSeconds,
                  'steps': [
                    for (final step in leg.maneuvers)
                      {
                        'distance': step.distanceMeters,
                        'duration': step.durationSeconds,
                        'name': step.streetName ?? '',
                        'maneuver': {
                          'type': step.type.name,
                          'modifier': ?step.modifier?.apiName,
                          'instruction': ?step.instruction,
                          if (step.location case final point?)
                            'location': pointToGeoJson(point),
                        },
                      },
                  ],
                },
            ],
          },
      ],
    };
  }

  Future<Map<String, dynamic>> getIsochrone(
    GeoPoint center, {
    required List<int> contoursMinutes,
    String profile = 'driving',
  }) async {
    final zones = (await client.isochrone(
      center,
      minutes: contoursMinutes,
      mode: _mode(profile),
    )).data;
    return _collection([
      for (final zone in zones)
        if (zone.rings.isNotEmpty)
          {
            'type': 'Feature',
            'properties': {'contour': zone.minutes},
            'geometry': {
              'type': 'Polygon',
              'coordinates': [
                for (final ring in zone.rings)
                  [for (final point in ring) pointToGeoJson(point)],
              ],
            },
          },
    ]);
  }

  /// Seconds and metres between every pair. [sources] and [destinations] are
  /// positions in [coordinates]; all of them when null.
  Future<Map<String, dynamic>> getMatrix(
    List<GeoPoint> coordinates, {
    List<int>? sources,
    List<int>? destinations,
    String profile = 'driving',
  }) async {
    List<GeoPoint> pick(List<int>? indexes) => indexes == null
        ? coordinates
        : [for (final index in indexes) coordinates[index]];
    final matrix = (await client.matrix(
      origins: pick(sources),
      destinations: pick(destinations),
      mode: _mode(profile),
    )).data;
    return {
      'code': 'Ok',
      'durations': matrix.durations,
      'distances': matrix.distances,
    };
  }

  /// Best order of the stops.
  Future<Map<String, dynamic>> getOptimization(
    List<GeoPoint> waypoints, {
    String profile = 'driving',
    bool? roundtrip,
  }) async {
    final trip = (await client.optimize(
      waypoints,
      mode: _mode(profile),
      roundtrip: roundtrip,
    )).data;
    return {
      'code': 'Ok',
      'waypoints': [
        for (final stop in trip.waypoints)
          {
            'waypoint_index': stop.tripIndex,
            'name': stop.name ?? '',
            'location': pointToGeoJson(stop.location),
          },
      ],
      'trips': [_line(trip.route)],
    };
  }
}

String? _language(String? value) => value?.split(RegExp('[-_]')).first;

TransportMode _mode(String profile) =>
    TransportMode.values.asNameMap()[profile] ?? TransportMode.driving;

Map<String, dynamic> _collection(List<Map<String, dynamic>> features) => {
  'type': 'FeatureCollection',
  'features': features,
};

Map<String, dynamic> _pointGeometry(GeoPoint point) => {
  'type': 'Point',
  'coordinates': pointToGeoJson(point),
};

Map<String, dynamic> _line(OamRoute route) => {
  'distance': route.distanceMeters,
  'duration': route.durationSeconds,
  'geometry': {
    'type': 'LineString',
    'coordinates': [for (final point in route.points) pointToGeoJson(point)],
  },
};
