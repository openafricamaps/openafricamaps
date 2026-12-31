import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:http/http.dart' as http;

import 'errors.dart';
import 'models.dart';

/// One GPS point of `mapMatching()`.
class TrackPoint {
  const TrackPoint(this.location, {this.time, this.accuracyMeters});

  final GeoPoint location;
  final DateTime? time;
  final double? accuracyMeters;
}

/// Calls the OpenAfricaMaps API.
///
/// ```dart
/// final oam = OamClient(baseUrl: 'https://maps.example.org');
/// final found = await oam.search('pharmacie', near: const GeoPoint(12.64, -8.0));
/// ```
///
/// Every method throws an [OamApiException] when the API refuses, and a
/// [TimeoutException] or [http.ClientException] when it cannot be reached.
class OamClient {
  OamClient({
    required String baseUrl,
    String? apiKey,
    this.timeout = const Duration(seconds: 15),
    this.maxRetries = 2,
    http.Client? httpClient,
  }) : baseUrl = _normalize(baseUrl),
       apiKey = (apiKey?.trim().isEmpty ?? true) ? null : apiKey!.trim(),
       _http = httpClient ?? http.Client();

  /// Ends with `/v1`.
  final String baseUrl;
  final String? apiKey;
  final Duration timeout;

  /// Extra attempts after a 429 or 503 answer.
  final int maxRetries;
  final http.Client _http;

  /// Releases the connections; the client cannot be used afterwards.
  void close() => _http.close();

  // ── Search ────────────────────────────────────────────────────────────────

  /// Finds the position of an address or a locality.
  Future<OamResponse<List<GeocodeResult>>> geocode(
    String query, {
    String? country,
    String? lang,
    GeoPoint? near,
    int? limit,
    bool? worldwide,
  }) => _get('/places/geocode', {
    'q': query,
    'country': country,
    'lang': lang,
    'at': near,
    'limit': limit,
    'worldwide': worldwide,
  }, _list(GeocodeResult.fromJson));

  /// Suggestions while the user types.
  Future<OamResponse<List<GeocodeResult>>> autocomplete(
    String query, {
    String? country,
    String? lang,
    GeoPoint? near,
    int? limit,
    bool? worldwide,
  }) => _get('/places/autocomplete', {
    'q': query,
    'country': country,
    'lang': lang,
    'at': near,
    'limit': limit,
    'worldwide': worldwide,
  }, _list(GeocodeResult.fromJson));

  /// One entry per query, in the same order.
  Future<OamResponse<List<BatchItem<List<GeocodeResult>>>>> geocodeBatch(
    List<String> queries, {
    String? country,
    String? lang,
    GeoPoint? near,
    int? limit,
  }) => _post('/places/geocode/batch', {
    'items': [
      for (final query in queries)
        _compact({
          'q': query,
          'country': country,
          'lang': lang,
          'at': near?.toJson(),
          'limit': limit,
        }),
    ],
  }, _batch((json) => listOf(json['results'], GeocodeResult.fromJson)));

  /// Describes a position. [withStreet] adds the street, in `address`.
  Future<OamResponse<ReverseGeocodeResult>> reverse(
    GeoPoint at, {
    bool withStreet = false,
    String? lang,
  }) => _get('/places/geocode/reverse', {
    'at': at,
    'detail': withStreet ? 'address' : null,
    'language': lang,
  }, _one(ReverseGeocodeResult.fromJson));

  Future<OamResponse<List<BatchItem<ReverseGeocodeResult>>>> reverseBatch(
    List<GeoPoint> points, {
    bool withStreet = false,
  }) => _post('/places/geocode/reverse/batch', {
    'points': [
      for (final point in points)
        {...point.toJson(), if (withStreet) 'detail': 'address'},
    ],
  }, _batch((json) => ReverseGeocodeResult.fromJson(json['result'] as Json)));

  /// Places and addresses in one call; [limit] applies to each.
  Future<OamResponse<SearchResult>> search(
    String query, {
    String? country,

    /// Nearest places first, and closer addresses preferred.
    GeoPoint? near,

    /// Keeps the places within this distance; needs [near].
    int? radiusMeters,
    int? limit,

    /// Also search addresses outside the default country.
    bool? worldwide,
  }) => _get('/places/search', {
    'q': query,
    'country': country,
    'near': near,
    'radius': radiusMeters,
    'limit': limit,
    'worldwide': worldwide,
  }, _one(SearchResult.fromJson));

  /// Checks a written address ("Rue 14, Badalabougou, Bamako") piece by piece
  /// and proposes a clean version. [near] chooses between places of the same
  /// name.
  Future<OamResponse<AddressValidationResult>> validateAddress(
    String address, {
    String? country,
    GeoPoint? near,
  }) => _get('/places/address-validation', {
    'address': address,
    'country': country,
    'near': near,
  }, _one(AddressValidationResult.fromJson));

  /// Plus Code of a position. With [near], the answer also has the short code
  /// to write next to the name of that town. [precise] marks a square of 3 m
  /// instead of 14 m.
  Future<OamResponse<PlusCodeResult>> encodePlusCode(
    GeoPoint at, {
    GeoPoint? near,
    bool precise = false,
  }) => _get('/places/plus-codes', {
    'at': at,
    'near': near,
    'length': precise ? 11 : null,
  }, _one(PlusCodeResult.fromJson));

  /// Position of a Plus Code. A short code needs [near].
  Future<OamResponse<PlusCodeResult>> decodePlusCode(
    String code, {
    GeoPoint? near,
  }) => _get('/places/plus-codes', {
    'code': code,
    'near': near,
  }, _one(PlusCodeResult.fromJson));

  // ── Places and geography ──────────────────────────────────────────────────

  /// One page of places; the next one starts at `meta.nextCursor`.
  Future<OamResponse<List<Place>>> places({
    String? country,

    /// Area id; the areas it contains are included.
    String? area,

    /// Locality id.
    String? locality,
    String? query,

    /// Category slug, see [categories].
    String? category,

    /// `osm`, `custom` (added by the operator) or `overture`.
    String? source,
    GeoPoint? near,

    /// Needs [near].
    int? radiusMeters,
    GeoBounds? bounds,
    bool? openNow,
    int? limit,
    String? cursor,
  }) => _get('/places', {
    'country': country,
    'area': area,
    'locality': locality,
    'q': query,
    'category': category,
    'source': source,
    'near': near,
    'radius': radiusMeters,
    'bbox': bounds,
    'openNow': openNow,
    'limit': limit,
    'cursor': cursor,
  }, _list(Place.fromJson));

  Future<OamResponse<Place>> place(String id) => _get(
    '/places/${Uri.encodeComponent(id)}',
    const {},
    _one(Place.fromJson),
  );

  Future<OamResponse<List<PlaceCategory>>> categories() =>
      _get('/places/categories', const {}, _list(PlaceCategory.fromJson));

  /// Places close to a route, in the order they are met.
  Future<OamResponse<List<Place>>> placesAlongRoute(
    List<GeoPoint> route, {
    int? bufferMeters,
    String? category,
    String? query,
    bool? openNow,
    int? limit,
  }) => _post('/places/along-route', {
    'route': {
      'type': 'LineString',
      'coordinates': [for (final point in route) pointToGeoJson(point)],
    },
    'bufferMeters': bufferMeters,
    'category': category,
    'q': query,
    'openNow': openNow,
    'limit': limit,
  }, _list(Place.fromJson));

  /// Counts places by category around [center], or inside [polygon].
  Future<OamResponse<PlacesAggregate>> aggregatePlaces({
    GeoPoint? center,
    int? radiusMeters,

    /// Outline of the zone; closed automatically.
    List<GeoPoint>? polygon,
    List<String>? categories,
  }) {
    if ((center == null) == (polygon == null)) {
      throw ArgumentError('Give either a center or a polygon.');
    }
    return _post('/places/aggregate', {
      'center': center?.toJson(),
      'radiusMeters': center == null ? null : radiusMeters,
      'polygon': polygon == null
          ? null
          : {
              'type': 'Polygon',
              'coordinates': [
                [
                  for (final point in polygon) pointToGeoJson(point),
                  if (polygon.first != polygon.last)
                    pointToGeoJson(polygon.first),
                ],
              ],
            },
      'categories': categories,
    }, _one(PlacesAggregate.fromJson));
  }

  Future<OamResponse<List<Country>>> countries() =>
      _get('/regions/countries', const {}, _list(Country.fromJson));

  Future<OamResponse<Country>> country(String iso2) => _get(
    '/regions/countries/${Uri.encodeComponent(iso2)}',
    const {},
    _one(Country.fromJson),
  );

  /// Administrative areas of a country, widest first.
  Future<OamResponse<List<Area>>> areas(
    String iso2, {

    /// 1 (widest) to 4.
    int? level,

    /// Id of the area that directly contains them.
    String? parent,
    String? query,
    int? limit,
  }) => _get('/regions/countries/${Uri.encodeComponent(iso2)}/areas', {
    'level': level,
    'parent': parent,
    'q': query,
    'limit': limit,
  }, _list(Area.fromJson));

  /// One area, with the areas that contain it.
  Future<OamResponse<Area>> area(String idOrSlug) => _get(
    '/regions/areas/${Uri.encodeComponent(idOrSlug)}',
    const {},
    _one(Area.fromJson),
  );

  /// Cities, villages and neighbourhoods.
  Future<OamResponse<List<Locality>>> localities({
    String? country,

    /// Exact names come first, then those that begin with it.
    String? query,

    /// One kind or several, e.g. `QUARTER`.
    List<String>? kinds,

    /// Area id; the areas it contains are included.
    String? area,
    int? limit,

    /// Adds `boundary`, and leaves out localities without one. Heavy.
    bool? withBoundary,
  }) => _get('/regions/localities', {
    'country': country,
    'q': query,
    'kind': kinds?.join(','),
    'area': area,
    'limit': limit,
    'geometry': withBoundary,
  }, _list(Locality.fromJson));

  /// One locality, by the id that [localities] or [reverse] gave.
  Future<OamResponse<Locality>> locality(
    String id, {

    /// Adds `boundary`, empty when none is known.
    bool? withBoundary,
  }) => _get('/regions/localities/${Uri.encodeComponent(id)}', {
    'geometry': withBoundary,
  }, _one(Locality.fromJson));

  /// Zones that contain each point; [GeofenceResult.point] is its position in
  /// the list. Nothing is stored: send the zones with the points. Up to 100
  /// points and 50 zones.
  Future<OamResponse<List<GeofenceResult>>> geofence({
    required List<GeoPoint> points,
    required List<GeofenceZone> zones,
  }) => _post('/regions/geofence', {
    'points': [for (final point in points) point.toJson()],
    'zones': [for (final zone in zones) zone.toJson()],
  }, _list(GeofenceResult.fromJson));

  /// Time zone and local time of a place, now or at [time].
  Future<OamResponse<TimeZoneResult>> timeZone(
    GeoPoint at, {
    DateTime? time,
    String? lang,
  }) => _get('/regions/timezone', {
    'at': at,
    'time': _iso(time),
    'language': lang,
  }, _one(TimeZoneResult.fromJson));

  // ── Routes ────────────────────────────────────────────────────────────────

  Future<OamResponse<DirectionsResult>> directions({
    required GeoPoint from,
    required GeoPoint to,
    List<GeoPoint> via = const [],
    TransportMode? mode,
    bool? alternatives,
    List<AvoidFeature> avoid = const [],
    DateTime? departureTime,
  }) {
    if (via.isNotEmpty) {
      return _post('/routes/directions', {
        'waypoints': [
          for (final point in [from, ...via, to]) point.toJson(),
        ],
        'mode': mode?.name,
        'alternatives': alternatives,
        'avoid': avoid.isEmpty ? null : [for (final item in avoid) item.name],
        'departure_time': _iso(departureTime),
      }, _one(DirectionsResult.fromJson));
    }
    return _get('/routes/directions', {
      'from': from,
      'to': to,
      'mode': mode?.name,
      'alternatives': alternatives,
      'avoid': _names(avoid),
      'departure_time': _iso(departureTime),
    }, _one(DirectionsResult.fromJson));
  }

  /// A route with written and spoken instructions, for `NavigationSession`.
  Future<OamResponse<DirectionsResult>> navigation({
    required GeoPoint from,
    required GeoPoint to,
    TransportMode? mode,
    String? lang,
    List<AvoidFeature> avoid = const [],
    DateTime? departureTime,

    /// Named in the arrival instruction.
    String? destinationName,
  }) => _get('/routes/navigation', {
    'from': from,
    'to': to,
    'mode': mode?.name,
    'language': lang,
    'avoid': _names(avoid),
    'departure_time': _iso(departureTime),
    'destination_name': destinationName,
  }, _one(DirectionsResult.fromJson));

  Future<OamResponse<EtaResult>> eta({
    required GeoPoint from,
    required GeoPoint to,
    TransportMode? mode,
    DateTime? departAt,
    List<AvoidFeature> avoid = const [],
  }) => _get('/routes/eta', {
    'from': from,
    'to': to,
    'mode': mode?.name,
    'depart_at': _iso(departAt),
    'avoid': _names(avoid),
  }, _one(EtaResult.fromJson));

  /// Durations and distances from every origin to every destination.
  Future<OamResponse<MatrixResult>> matrix({
    required List<GeoPoint> origins,
    List<GeoPoint>? destinations,
    TransportMode? mode,

    /// Now when null. Counts when the service has rush hours.
    DateTime? departureTime,
  }) => _get('/routes/matrix', {
    'origins': origins.join(';'),
    'destinations': destinations?.join(';'),
    'mode': mode?.name,
    'departure_time': _iso(departureTime),
  }, _one(MatrixResult.fromJson));

  /// Puts a recorded GPS track back on the roads.
  Future<OamResponse<MapMatchResult>> mapMatching(
    List<TrackPoint> path, {
    TransportMode? mode,
  }) => _post('/routes/map-matching', {
    'mode': mode?.name,
    'path': [
      for (final point in path)
        _compact({
          ...point.location.toJson(),
          'timestamp': point.time == null
              ? null
              : point.time!.millisecondsSinceEpoch ~/ 1000,
          'accuracyMeters': point.accuracyMeters,
        }),
    ],
  }, _one(MapMatchResult.fromJson));

  /// Best order to visit [waypoints].
  Future<OamResponse<OptimizeResult>> optimize(
    List<GeoPoint> waypoints, {
    TransportMode? mode,

    /// Come back to the starting point.
    bool? roundtrip,

    /// Keep the first point first.
    bool startAtFirst = false,

    /// Keep the last point last.
    bool endAtLast = false,

    /// Stops that must come before others, as indices of [waypoints]:
    /// `[(1, 2)]` passes by waypoint 1, the pickup, before waypoint 2, its
    /// delivery.
    List<(int, int)>? before,

    /// Now when null. Counts when the service has rush hours.
    DateTime? departureTime,
  }) => _post('/routes/optimize', {
    'waypoints': [for (final point in waypoints) point.toJson()],
    'mode': mode?.name,
    'departure_time': _iso(departureTime),
    'roundtrip': roundtrip,
    'source': startAtFirst ? 'first' : null,
    'destination': endAtLast ? 'last' : null,
    'before': before == null
        ? null
        : [
            for (final (first, then) in before) [first, then],
          ],
  }, _one(OptimizeResult.fromJson));

  /// Shares stops between several drivers: who serves what, in which order,
  /// within capacities and hours. Up to 20 vehicles and 80 stops.
  Future<OamResponse<FleetResult>> optimizeFleet({
    required List<FleetVehicle> vehicles,
    required List<FleetStop> stops,
    TransportMode? mode,

    /// Now when null.
    DateTime? departureTime,

    /// Tours of similar length rather than the shortest total.
    bool? balance,

    /// `false` leaves out the line of each tour, for a faster answer.
    bool? withLines,
  }) => _post('/routes/optimize/fleet', {
    'vehicles': [
      for (final vehicle in vehicles)
        _compact({
          'id': vehicle.id,
          'start': vehicle.start.toJson(),
          'end': vehicle.end?.toJson(),
          'openEnd': vehicle.openEnd,
          'capacity': vehicle.capacity,
          'maxStops': vehicle.maxStops,
          'availableFrom': _iso(vehicle.availableFrom),
          'availableUntil': _iso(vehicle.availableUntil),
        }),
    ],
    'stops': [
      for (final stop in stops)
        _compact({
          'id': stop.id,
          ...stop.at.toJson(),
          'demand': stop.demand,
          'serviceSeconds': stop.serviceTime?.inSeconds,
          'notBefore': _iso(stop.notBefore),
          'notAfter': _iso(stop.notAfter),
        }),
    ],
    'mode': mode?.name,
    'departureTime': _iso(departureTime),
    'balance': balance,
    'geometry': withLines,
  }, _one(FleetResult.fromJson));

  /// Closest points on a road.
  Future<OamResponse<NearestResult>> nearest(
    GeoPoint at, {
    TransportMode? mode,
    int? number,
  }) => _get('/routes/nearest', {
    'at': at,
    'mode': mode?.name,
    'number': number,
  }, _one(NearestResult.fromJson));

  /// Zones reachable within each number of minutes.
  Future<OamResponse<List<Isochrone>>> isochrone(
    GeoPoint center, {
    required List<int> minutes,
    TransportMode? mode,

    /// Now when null. Counts when the service has rush hours.
    DateTime? departureTime,
  }) => _get('/routes/isochrone', {
    'center': center,
    'contours': minutes.join(','),
    'mode': mode?.name,
    'departure_time': _iso(departureTime),
  }, (data) => listOf((data as Json)['features'], Isochrone.fromJson));

  // ── Maps and offline ──────────────────────────────────────────────────────

  Future<OamResponse<List<MapStyleInfo>>> mapStyles() =>
      _get('/maps/styles', const {}, _list(MapStyleInfo.fromJson));

  Future<OamResponse<MapMetadata>> mapMetadata() =>
      _get('/maps/metadata', const {}, _one(MapMetadata.fromJson));

  /// Address of a MapLibre style. Holds the API key: do not share it.
  String styleUrl([String styleId = 'light', String? lang]) => _uri(
    '/maps/styles/${Uri.encodeComponent(styleId)}',
    {'lang': lang, 'key': apiKey},
  ).toString();

  /// Address of a map picture. Holds the API key: do not share it.
  String staticMapUrl({
    required GeoPoint center,
    double? zoom,

    /// In pixels.
    int width = 600,
    int height = 400,
    bool dark = false,

    /// `png` or `webp`: Flutter does not display `svg` by itself.
    String format = 'png',

    /// 1 or 2, for dense screens.
    int? scale,
    List<GeoPoint> markers = const [],
    List<GeoPoint> path = const [],
  }) => _uri('/maps/static', {
    'center': center,
    'zoom': zoom,
    'size': '${width}x$height',
    'theme': dark ? 'dark' : 'light',
    'format': format,
    'scale': scale,
    'markers': markers.isEmpty ? null : markers.join('|'),
    'path': path.isEmpty ? null : path.join(';'),
    'key': apiKey,
  }).toString();

  String get pmtilesUrl =>
      _uri('/maps/tiles/basemap.pmtiles', {'key': apiKey}).toString();

  /// Page listing the licences and the data sources.
  String get legalUrl => '${Uri.parse(baseUrl).origin}/legal';

  Future<OamResponse<List<OfflinePack>>> offlinePacks() =>
      _get('/maps/offline/packs', const {}, _list(OfflinePack.fromJson));

  String offlinePackDownloadUrl(String id) => _uri(
    '/maps/offline/packs/${Uri.encodeComponent(id)}/download',
    {'key': apiKey},
  ).toString();

  /// SQLite search database of a pack.
  String offlinePackSearchUrl(String id) => _uri(
    '/maps/offline/packs/${Uri.encodeComponent(id)}/search',
    {'key': apiKey},
  ).toString();

  // ── Service ───────────────────────────────────────────────────────────────

  /// What this server can do; needs no key.
  Future<OamResponse<Capabilities>> capabilities() =>
      _get('/capabilities', const {}, _one(Capabilities.fromJson));

  /// Status announced by the API, `ok` when it works; needs no key.
  Future<OamResponse<String>> health() =>
      _get('/health', const {}, (data) => (data as Json)['status'] as String);

  // ── Transport ─────────────────────────────────────────────────────────────

  Uri _uri(String path, [Map<String, Object?> query = const {}]) {
    final values = {
      for (final MapEntry(:key, :value) in query.entries)
        if (value != null && value.toString().isNotEmpty) key: value.toString(),
    };
    final uri = Uri.parse('$baseUrl$path');
    return values.isEmpty ? uri : uri.replace(queryParameters: values);
  }

  Future<OamResponse<T>> _get<T>(
    String path,
    Map<String, Object?> query,
    T Function(Object?) read,
  ) => _send(() => http.Request('GET', _uri(path, query)), read);

  Future<OamResponse<T>> _post<T>(
    String path,
    Map<String, Object?> body,
    T Function(Object?) read,
  ) => _send(
    () => http.Request('POST', _uri(path))
      ..headers['Content-Type'] = 'application/json'
      ..body = jsonEncode(_compact(body)),
    read,
  );

  Future<OamResponse<T>> _send<T>(
    http.Request Function() build,
    T Function(Object?) read,
  ) async {
    for (var attempt = 0; ; attempt++) {
      // A request can be sent only once.
      final request = build();
      if (apiKey != null) request.headers['Authorization'] = 'Bearer $apiKey';
      final response = await _http
          .send(request)
          .then(http.Response.fromStream)
          .timeout(timeout);
      final status = response.statusCode;
      final Json? body = _decode(response);

      if (status >= 200 && status < 300) {
        if (body == null || !body.containsKey('data')) {
          throw OamApiException(
            'INVALID_RESPONSE',
            'The address does not answer like OpenAfricaMaps.',
            status: status,
          );
        }
        return OamResponse(
          data: read(body['data']),
          meta: OamMeta(body['meta'] as Json? ?? const {}),
          attribution: listOf(body['attribution'], Attribution.fromJson),
          requestId: body['requestId'] as String?,
        );
      }
      if ((status == 429 || status == 503) && attempt < maxRetries) {
        await Future<void>.delayed(
          _delay(response.headers['retry-after'], attempt),
        );
        continue;
      }
      final error = body?['error'];
      final details = error is Json ? error : const <String, dynamic>{};
      throw OamApiException(
        details['code'] as String? ?? 'HTTP_$status',
        details['message']?.toString() ?? 'Request failed with HTTP $status',
        status: status,
        field: details['field'] as String?,
        requestId: details['requestId'] as String?,
        docs: details['docs'] as String?,
      );
    }
  }
}

String _normalize(String raw) {
  final trimmed = raw.trim().replaceFirst(RegExp(r'/+$'), '');
  return trimmed.endsWith('/v1') ? trimmed : '$trimmed/v1';
}

/// Null when the body is not a JSON object, e.g. the page of a proxy.
Json? _decode(http.Response response) {
  try {
    final body = jsonDecode(utf8.decode(response.bodyBytes));
    return body is Json ? body : null;
  } on FormatException {
    return null;
  }
}

Duration _delay(String? retryAfter, int attempt) {
  final seconds = int.tryParse(retryAfter ?? '') ?? 0;
  return seconds > 0
      ? Duration(seconds: min(seconds, 10))
      : Duration(milliseconds: 200 * (1 << attempt));
}

Map<String, Object?> _compact(Map<String, Object?> values) => {
  for (final MapEntry(:key, :value) in values.entries) key: ?value,
};

String? _names(List<Enum> values) =>
    values.isEmpty ? null : values.map((value) => value.name).join(',');

String? _iso(DateTime? time) => time?.toUtc().toIso8601String();

T Function(Object?) _one<T>(T Function(Json) read) =>
    (data) => read(data as Json);

List<T> Function(Object?) _list<T>(T Function(Json) read) =>
    (data) => listOf(data, read);

List<BatchItem<T>> Function(Object?) _batch<T>(T Function(Json) read) =>
    (data) => listOf(
      data,
      (json) => json['ok'] == true
          ? BatchItem(index: json['index'] as int, value: read(json))
          : BatchItem(
              index: json['index'] as int,
              error: json['error']?.toString() ?? 'UNKNOWN',
            ),
    );
