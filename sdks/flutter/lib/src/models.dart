import 'package:flutter/foundation.dart' show immutable;

typedef Json = Map<String, dynamic>;

List<T> listOf<T>(Object? raw, T Function(Json) read) => [
  for (final item in raw as List<dynamic>? ?? const []) read(item as Json),
];

T? _maybe<T>(Object? raw, T Function(Json) read) =>
    raw == null ? null : read(raw as Json);

double? _double(Object? raw) => (raw as num?)?.toDouble();

DateTime? _date(Object? raw) =>
    raw == null ? null : DateTime.parse(raw as String);

/// GeoJSON writes `[longitude, latitude]`.
GeoPoint pointOf(Object? raw) {
  final pair = raw as List<dynamic>;
  return GeoPoint((pair[1] as num).toDouble(), (pair[0] as num).toDouble());
}

List<double> pointToGeoJson(GeoPoint point) => [
  point.longitude,
  point.latitude,
];

List<GeoPoint> _line(Object? geometry) => [
  for (final pair in (geometry as Json)['coordinates'] as List<dynamic>)
    pointOf(pair),
];

/// Rings of a GeoJSON Polygon: the outline, then its holes.
List<List<GeoPoint>> _rings(Object? coordinates) => [
  for (final ring in coordinates as List<dynamic>)
    [for (final pair in ring as List<dynamic>) pointOf(pair)],
];

/// A position in degrees.
@immutable
class GeoPoint {
  const GeoPoint(this.latitude, this.longitude);

  factory GeoPoint.fromJson(Json json) =>
      GeoPoint(_double(json['latitude'])!, _double(json['longitude'])!);

  final double latitude;
  final double longitude;

  bool get isValid =>
      latitude.isFinite &&
      longitude.isFinite &&
      latitude.abs() <= 90 &&
      longitude.abs() <= 180;

  Json toJson() => {'latitude': latitude, 'longitude': longitude};

  @override
  bool operator ==(Object other) =>
      other is GeoPoint &&
      other.latitude == latitude &&
      other.longitude == longitude;

  @override
  int get hashCode => Object.hash(latitude, longitude);

  /// `latitude,longitude`, as the API reads it.
  @override
  String toString() => '$latitude,$longitude';
}

/// Rectangle on the map, in degrees.
@immutable
class GeoBounds {
  const GeoBounds({
    required this.west,
    required this.south,
    required this.east,
    required this.north,
  });

  factory GeoBounds.fromJson(List<dynamic> json) => GeoBounds(
    west: _double(json[0])!,
    south: _double(json[1])!,
    east: _double(json[2])!,
    north: _double(json[3])!,
  );

  /// The smallest rectangle around [points], which must not be empty.
  factory GeoBounds.around(Iterable<GeoPoint> points) {
    final first = points.first;
    var (west, south, east, north) = (
      first.longitude,
      first.latitude,
      first.longitude,
      first.latitude,
    );
    for (final point in points) {
      if (point.longitude < west) west = point.longitude;
      if (point.longitude > east) east = point.longitude;
      if (point.latitude < south) south = point.latitude;
      if (point.latitude > north) north = point.latitude;
    }
    return GeoBounds(west: west, south: south, east: east, north: north);
  }

  final double west;
  final double south;
  final double east;
  final double north;

  GeoPoint get center => GeoPoint((south + north) / 2, (west + east) / 2);

  @override
  String toString() => '$west,$south,$east,$north';
}

enum TransportMode { driving, motorcycle, tricycle, truck, walking, cycling }

enum AvoidFeature { tolls, ferries, highways, unpaved }

TransportMode? _mode(Object? raw) =>
    raw == null ? null : TransportMode.values.asNameMap()[raw as String];

// ── Envelope ────────────────────────────────────────────────────────────────

/// Every answer of the API: the data, and what the API says about it.
class OamResponse<T> {
  const OamResponse({
    required this.data,
    required this.meta,
    required this.attribution,
    this.requestId,
  });

  final T data;
  final OamMeta meta;

  /// Sources to credit wherever the data is shown.
  final List<Attribution> attribution;

  /// Quote it when reporting a problem to the operator of the API.
  final String? requestId;
}

/// What an endpoint says about its answer; each one sets the fields that apply.
class OamMeta {
  const OamMeta(this.json);

  /// Every field, including those without a getter here.
  final Json json;

  /// Lists: number of items returned.
  int? get count => json['count'] as int?;

  /// `places()`: pass it as `cursor` to get the next page; null on the last one.
  String? get nextCursor => json['nextCursor'] as String?;

  /// `autocomplete()`: shorter queries always return an empty list.
  int? get minLength => json['minLength'] as int?;

  /// Routes: null when the requested mode was served.
  ModeFallback? get modeFallback =>
      _maybe(json['modeFallback'], ModeFallback.fromJson);
}

/// No engine for the requested mode answered and the result was computed for
/// another one: a truck may be sent on a road it cannot use.
class ModeFallback {
  ModeFallback.fromJson(Json json)
    : requested = _mode(json['requested']),
      used = _mode(json['used']),
      message = json['message'] as String? ?? '';

  final TransportMode? requested;
  final TransportMode? used;
  final String message;
}

class Attribution {
  Attribution.fromJson(Json json)
    : source = json['source'] as String,
      license = json['license'] as String? ?? '',
      url = json['url'] as String?;

  final String source;
  final String license;
  final String? url;
}

// ── Search ──────────────────────────────────────────────────────────────────

class GeocodeAddress {
  GeocodeAddress.fromJson(Json json)
    : houseNumber = json['houseNumber'] as String?,
      road = json['road'] as String?,
      neighbourhood = json['neighbourhood'] as String?,
      suburb = json['suburb'] as String?,
      city = json['city'] as String?,
      municipality = json['municipality'] as String?,
      county = json['county'] as String?,
      state = json['state'] as String?,
      country = json['country'] as String?,
      countryCode = json['countryCode'] as String?,
      postcode = json['postcode'] as String?;

  final String? houseNumber;
  final String? road;
  final String? neighbourhood;
  final String? suburb;
  final String? city;
  final String? municipality;
  final String? county;
  final String? state;
  final String? country;
  final String? countryCode;
  final String? postcode;
}

class GeocodeResult {
  GeocodeResult.fromJson(Json json)
    : source = json['source'] as String,
      type = json['type'] as String,
      id = json['id'] as String?,
      name = json['name'] as String,
      displayName = json['displayName'] as String?,
      countryCode = json['countryCode'] as String?,
      location = _maybe(json['location'], GeoPoint.fromJson),
      confidence = _double(json['confidence']),
      address = _maybe(json['address'], GeocodeAddress.fromJson),
      matchedSubstrings = [
        for (final match
            in json['matchedSubstrings'] as List<dynamic>? ?? const [])
          (
            offset: (match as Json)['offset'] as int,
            length: match['length'] as int,
          ),
      ];

  /// `local`: areas and localities; `osm`: streets and places.
  final String source;

  /// `country`, `admin_area`, `locality` or `plus_code`; the OSM type otherwise.
  final String type;
  final String? id;

  /// Short label. For a `plus_code` result, the full code.
  final String name;

  /// Label with its surroundings, e.g. "Rue 14, Hamdallaye, Bamako".
  final String? displayName;
  final String? countryCode;

  /// Null for an area whose centre is unknown.
  final GeoPoint? location;

  /// 0 to 1; null for `osm` results, which have no comparable score.
  final double? confidence;
  final GeocodeAddress? address;

  /// `autocomplete()` only: where the query matches, in [label].
  final List<({int offset, int length})> matchedSubstrings;

  String get label => displayName ?? name;
}

/// One item of a batch: either [value] or [error] is set.
class BatchItem<T> {
  const BatchItem({required this.index, this.value, this.error});

  final int index;
  final T? value;
  final String? error;

  bool get ok => error == null;
}

class SearchResult {
  SearchResult.fromJson(Json json)
    : places = listOf(json['places'], Place.fromJson),
      addresses = listOf(json['addresses'], GeocodeResult.fromJson);

  final List<Place> places;
  final List<GeocodeResult> addresses;
}

class PlusCode {
  PlusCode.fromJson(Json json)
    : global = json['global'] as String,
      local = json['local'] as String;

  final String global;
  final String local;
}

class StreetAddress {
  StreetAddress.fromJson(Json json)
    : road = json['road'] as String?,
      houseNumber = json['houseNumber'] as String?,
      postcode = json['postcode'] as String?,
      displayName = json['displayName'] as String?;

  final String? road;
  final String? houseNumber;
  final String? postcode;
  final String? displayName;
}

/// A well-known place near a point.
class Landmark {
  Landmark.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      category = json['category'] as String?,
      distanceMeters = _double(json['distanceMeters'])!,
      direction = json['direction'] as String?;

  final String id;
  final String name;
  final String? category;
  final double distanceMeters;

  /// Where the point is, seen from the landmark (`N`, `NE`…); null when they
  /// coincide.
  final String? direction;
}

class ReverseGeocodeResult {
  ReverseGeocodeResult.fromJson(Json json)
    : country = CountryRef.fromJson(json['country'] as Json),
      breadcrumb = listOf(json['breadcrumb'], Area.fromJson),
      locality = _maybe(json['locality'], LocalityRef.fromJson),
      landmark = _maybe(json['landmark'], Landmark.fromJson),
      humanAddress = json['humanAddress'] as String,
      plusCode = PlusCode.fromJson(json['plusCode'] as Json),
      resolution = json['resolution'] as String,
      address = _maybe(json['address'], StreetAddress.fromJson);

  final CountryRef country;

  /// From the widest area to the deepest one.
  final List<Area> breadcrumb;
  final LocalityRef? locality;

  /// Best-known place within 500 m.
  final Landmark? landmark;

  /// Spoken-style address, e.g. "À 40 m au nord de Pharmacie X, Bolibana, Bamako".
  final String humanAddress;
  final PlusCode plusCode;

  /// `POLYGON`, `VORONOI` or `NEAREST`: how the locality was found.
  final String resolution;

  /// Only when asked for; null when no street is known nearby.
  final StreetAddress? address;
}

/// One piece of a written address.
class AddressPart {
  AddressPart.fromJson(Json json)
    : text = json['text'] as String,
      type = json['type'] as String,
      status = json['status'] as String,
      name = json['name'] as String?,
      location = _maybe(json['location'], GeoPoint.fromJson);

  /// As it was written.
  final String text;

  /// `plus_code`, `street`, `landmark`, `locality`, `area`, `country`,
  /// `detail` (door or flat number, kept as written) or `unknown`.
  final String type;

  /// `CONFIRMED`; `CORRECTED`: found under another spelling, in [name];
  /// `AMBIGUOUS`: several places bear this name; `NOT_FOUND`; `NOT_CHECKED`:
  /// door numbers are on no map.
  final String status;

  /// Name on the map.
  final String? name;
  final GeoPoint? location;
}

class AddressValidationResult {
  AddressValidationResult.fromJson(Json json)
    : verdict = json['verdict'] as String,
      precision = json['precision'] as String?,
      confirmedParts = json['confirmedParts'] as int,
      checkedParts = json['checkedParts'] as int,
      suggestedAddress = json['suggestedAddress'] as String?,
      location = _maybe(json['location'], GeoPoint.fromJson),
      place = _maybe(json['place'], ReverseGeocodeResult.fromJson),
      parts = listOf(json['parts'], AddressPart.fromJson);

  /// `CONFIRMED`, `TO_CONFIRM` (show [suggestedAddress] and ask the person) or
  /// `NOT_FOUND`.
  final String verdict;

  /// What [location] is the position of: a type of [AddressPart].
  final String? precision;
  final int confirmedParts;
  final int checkedParts;
  final String? suggestedAddress;
  final GeoPoint? location;

  /// Same answer as `reverse()`; null outside the installed countries.
  final ReverseGeocodeResult? place;
  final List<AddressPart> parts;
}

class PlusCodeResult {
  PlusCodeResult.fromJson(Json json)
    : code = json['code'] as String,
      shortCode = json['shortCode'] as String?,
      location = GeoPoint.fromJson(json['location'] as Json),
      bounds = GeoBounds.fromJson(json['bbox'] as List<dynamic>);

  /// Full code, e.g. "7C4HJXQW+MV".
  final String code;

  /// Only with `near`: "JXQW+MV", to write next to the name of the town.
  final String? shortCode;

  /// Centre of the square.
  final GeoPoint location;
  final GeoBounds bounds;
}

// ── Places and geography ────────────────────────────────────────────────────

class CountryRef {
  CountryRef.fromJson(Json json)
    : code = json['code'] as String,
      name = json['name'] as String;

  final String code;
  final String name;
}

class AreaRef {
  AreaRef.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      level = json['level'] as int,
      localType = json['localType'] as String?;

  final String id;
  final String name;
  final int level;
  final String? localType;
}

class LocalityRef {
  LocalityRef.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      kind = json['kind'] as String,
      distanceMeters = _double(json['distanceMeters']);

  final String id;
  final String name;
  final String kind;

  /// Set by `reverse()` only.
  final double? distanceMeters;
}

class PlaceCategory {
  PlaceCategory.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      slug = json['slug'] as String,
      icon = json['icon'] as String?,
      description = json['description'] as String?,
      parentId = json['parentId'] as String?;

  final String id;
  final String name;

  /// Value of the `category` filter.
  final String slug;
  final String? icon;

  /// [description] and [parentId] are set by `categories()` only.
  final String? description;
  final String? parentId;
}

class Place {
  Place.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      location = GeoPoint.fromJson(json['location'] as Json),
      address = json['address'] as String?,
      category = _maybe(json['category'], PlaceCategory.fromJson),
      phone = (json['contact'] as Json?)?['phone'] as String?,
      website = (json['contact'] as Json?)?['website'] as String?,
      openingHours = json['openingHours'] as String?,
      isOpenNow = json['isOpenNow'] as bool?,
      country = _maybe((json['geo'] as Json?)?['country'], CountryRef.fromJson),
      area = _maybe((json['geo'] as Json?)?['area'], AreaRef.fromJson),
      locality = _maybe(
        (json['geo'] as Json?)?['locality'],
        LocalityRef.fromJson,
      ),
      osmUrl = (json['osm'] as Json?)?['url'] as String?,
      tags = (json['tags'] as Json? ?? const {}).map(
        (key, value) => MapEntry(key, value.toString()),
      ),
      distanceMeters = _double(json['distanceMeters']),
      updatedAt = _date(json['updatedAt']);

  final String id;
  final String name;
  final GeoPoint location;
  final String? address;
  final PlaceCategory? category;
  final String? phone;
  final String? website;

  /// Raw OpenStreetMap `opening_hours` value.
  final String? openingHours;

  /// Null when the opening hours are unknown.
  final bool? isOpenNow;
  final CountryRef? country;
  final AreaRef? area;
  final LocalityRef? locality;

  /// Null for a place added by the operator.
  final String? osmUrl;

  /// Every OSM tag of the element.
  final Map<String, String> tags;

  /// Only when the search has a position or a route.
  final double? distanceMeters;
  final DateTime? updatedAt;
}

class PlacesAggregate {
  PlacesAggregate.fromJson(Json json)
    : total = json['total'] as int,
      categories = [
        for (final item in json['categories'] as List<dynamic>)
          (
            slug: (item as Json)['slug'] as String?,
            name: item['name'] as String?,
            count: item['count'] as int,
          ),
      ];

  final int total;

  /// Most frequent first; a null slug groups places without a category.
  final List<({String? slug, String? name, int count})> categories;
}

class Country {
  Country.fromJson(Json json)
    : code = json['code'] as String,
      iso3 = json['iso3'] as String?,
      name = json['name'] as String,
      status = json['status'] as String,
      osmDataTimestamp = _date(json['osmDataTimestamp']),
      timezone = json['timezone'] as String?,
      defaultLocale = json['defaultLocale'] as String?,
      center = _maybe((json['map'] as Json?)?['center'], GeoPoint.fromJson),
      defaultZoom = _double((json['map'] as Json?)?['defaultZoom']),
      levelLabels = [
        for (final item in json['levelLabels'] as List<dynamic>? ?? const [])
          (
            level: (item as Json)['level'] as int,
            singular: item['singular'] as String,
            plural: item['plural'] as String,
          ),
      ];

  /// ISO 3166-1 alpha-2, upper case.
  final String code;
  final String? iso3;
  final String name;
  final String status;

  /// Date of the OpenStreetMap data served for this country.
  final DateTime? osmDataTimestamp;
  final String? timezone;
  final String? defaultLocale;
  final GeoPoint? center;
  final double? defaultZoom;

  /// What this country calls each level: "Région", "Cercle"…
  final List<({int level, String singular, String plural})> levelLabels;
}

class Area {
  Area.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      slug = json['slug'] as String,
      level = json['level'] as int,
      localType = json['localType'] as String?,
      countryCode = json['countryCode'] as String?,
      parentId = json['parentId'] as String?,
      breadcrumb = listOf(json['breadcrumb'], Area.fromJson);

  final String id;
  final String name;
  final String slug;

  /// 1 (widest) to 4.
  final int level;
  final String? localType;
  final String? countryCode;
  final String? parentId;

  /// Set by `area()` only: from the widest area to this one, included.
  final List<Area> breadcrumb;
}

class Locality {
  Locality.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      slug = json['slug'] as String,
      kind = json['kind'] as String,
      countryCode = json['countryCode'] as String?,
      areaId = json['areaId'] as String?,
      location = _maybe(json['location'], GeoPoint.fromJson),
      boundary = switch (json['boundary']) {
        {'type': 'Polygon', 'coordinates': final Object rings} => [
          _rings(rings),
        ],
        {'type': 'MultiPolygon', 'coordinates': final List<dynamic> polygons} =>
          [for (final rings in polygons) _rings(rings)],
        _ => const [],
      },
      boundaryIsApproximate = json['boundaryIsApproximate'] as bool? ?? false;

  final String id;
  final String name;
  final String slug;

  /// CITY, TOWN, VILLAGE, HAMLET, SUBURB, QUARTER or NEIGHBOURHOOD.
  final String kind;
  final String? countryCode;
  final String? areaId;
  final GeoPoint? location;

  /// Polygons, each one an outline followed by its holes. Empty unless asked for.
  final List<List<List<GeoPoint>>> boundary;

  /// True when the boundary is an estimate, not an official one.
  final bool boundaryIsApproximate;
}

/// A zone of `geofence()`.
class GeofenceZone {
  /// An administrative area, by id or slug.
  GeofenceZone.area(this.id, String area) : _shape = {'area': area};

  /// The outline is closed automatically.
  GeofenceZone.polygon(this.id, List<GeoPoint> outline)
    : _shape = {
        'polygon': {
          'type': 'Polygon',
          'coordinates': [
            [
              for (final point in outline) pointToGeoJson(point),
              if (outline.first != outline.last) pointToGeoJson(outline.first),
            ],
          ],
        },
      };

  /// 50,000 m at most.
  GeofenceZone.circle(this.id, GeoPoint center, {required int radiusMeters})
    : _shape = {'center': center.toJson(), 'radiusMeters': radiusMeters};

  final String id;
  final Json _shape;

  Json toJson() => {'id': id, ..._shape};
}

class GeofenceResult {
  GeofenceResult.fromJson(Json json)
    : point = int.parse(json['point'] as String),
      inside = (json['inside'] as List<dynamic>).cast<String>(),
      nearest = switch (json['nearest']) {
        {'zone': final String zone, 'distanceMeters': final num distance} => (
          zone: zone,
          distanceMeters: distance.toDouble(),
        ),
        _ => null,
      };

  /// Position of the point in the list sent.
  final int point;

  /// Ids of the zones that contain it.
  final List<String> inside;

  /// Closest zone when it is in none, and the way to its edge.
  final ({String zone, double distanceMeters})? nearest;
}

class TimeZoneResult {
  TimeZoneResult.fromJson(Json json)
    : timeZone = json['timeZone'] as String,
      name = json['name'] as String,
      utcOffset = Duration(minutes: json['utcOffsetMinutes'] as int),
      localTime = json['localTime'] as String,
      country = CountryRef.fromJson(json['country'] as Json);

  /// IANA name, e.g. "Africa/Bamako".
  final String timeZone;
  final String name;
  final Duration utcOffset;

  /// Date and time over there with its offset. A `DateTime` would lose it.
  final String localTime;
  final CountryRef country;
}

// ── Routes ──────────────────────────────────────────────────────────────────

enum ManeuverType {
  depart,
  turn,
  roundabout,
  fork,
  merge,
  ramp,
  continueOn,
  arrive,
}

enum ManeuverModifier {
  left('left'),
  right('right'),
  slightLeft('slight left'),
  slightRight('slight right'),
  sharpLeft('sharp left'),
  sharpRight('sharp right'),
  straight('straight'),
  uturn('uturn');

  const ManeuverModifier(this.apiName);

  final String apiName;

  static ManeuverModifier? _parse(Object? raw) {
    for (final value in values) {
      if (value.apiName == raw) return value;
    }
    return null;
  }
}

/// A type this version does not know is shown as "keep going".
ManeuverType _maneuverType(Object? raw) =>
    ManeuverType.values.asNameMap()[raw] ?? ManeuverType.continueOn;

class ManeuverLandmark {
  ManeuverLandmark.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      category = json['category'] as String?,
      distanceMeters = _double(json['distanceMeters'])!,
      position = json['position'] as String;

  final String id;
  final String name;
  final String? category;
  final double distanceMeters;

  /// Turn `after` passing it, just `before` reaching it, or level with it (`at`).
  final String position;
}

class Lane {
  Lane.fromJson(Json json)
    : indications = (json['indications'] as List<dynamic>).cast<String>(),
      valid = json['valid'] as bool;

  final List<String> indications;

  /// Whether this lane leads where the route goes.
  final bool valid;
}

class RouteIntersection {
  RouteIntersection.fromJson(Json json)
    : location = GeoPoint.fromJson(json['location'] as Json),
      bearings = [
        for (final value in json['bearings'] as List<dynamic>) _double(value)!,
      ],
      lanes = listOf(json['lanes'], Lane.fromJson);

  final GeoPoint location;
  final List<double> bearings;
  final List<Lane> lanes;
}

class RouteManeuver {
  RouteManeuver.fromJson(Json json)
    : type = _maneuverType(json['type']),
      modifier = ManeuverModifier._parse(json['modifier']),
      exit = json['exit'] as int?,
      streetName = json['streetName'] as String?,
      distanceMeters = _double(json['distanceMeters']) ?? 0,
      durationSeconds = _double(json['durationSeconds']) ?? 0,
      location = _maybe(json['location'], GeoPoint.fromJson),
      instruction = json['instruction'] as String?,
      voiceInstruction = json['voiceInstruction'] as String?,
      landmark = _maybe(json['landmark'], ManeuverLandmark.fromJson),
      importance = json['importance'] as String? ?? 'normal',
      secondary = switch (json['secondary']) {
        final Json next => (
          type: _maneuverType(next['type']),
          modifier: ManeuverModifier._parse(next['modifier']),
          streetName: next['streetName'] as String?,
        ),
        _ => null,
      },
      bearingBefore = _double(json['bearingBefore']),
      bearingAfter = _double(json['bearingAfter']),
      intersections = listOf(json['intersections'], RouteIntersection.fromJson);

  final ManeuverType type;
  final ManeuverModifier? modifier;

  /// Roundabout exit number, from 1.
  final int? exit;
  final String? streetName;

  /// From the previous manoeuvre to this one.
  final double distanceMeters;
  final double durationSeconds;
  final GeoPoint? location;

  /// Set by `navigation()` only.
  final String? instruction;
  final String? voiceInstruction;

  /// Set by `navigation()` on turns without a street name, when one is known.
  final ManeuverLandmark? landmark;

  /// `critical`, `important`, `normal` or `low`.
  final String importance;

  /// A second turn, too close to the first to be announced on its own.
  final ({ManeuverType type, ManeuverModifier? modifier, String? streetName})?
  secondary;

  /// Headings in degrees (0 = north), null when unknown.
  final double? bearingBefore;
  final double? bearingAfter;

  /// Junctions met from this manoeuvre to the next one.
  final List<RouteIntersection> intersections;
}

class RouteLeg {
  RouteLeg.fromJson(Json json)
    : distanceMeters = _double(json['distanceMeters']) ?? 0,
      durationSeconds = _double(json['durationSeconds']) ?? 0,
      maneuvers = listOf(json['maneuvers'], RouteManeuver.fromJson);

  final double distanceMeters;
  final double durationSeconds;
  final List<RouteManeuver> maneuvers;
}

/// A computed trip. Not named `Route`, which Flutter uses for its screens.
class OamRoute {
  OamRoute.fromJson(Json json)
    : distanceMeters = _double(json['distanceMeters'])!,
      durationSeconds = _double(json['durationSeconds'])!,
      points = _line(json['geometry']),
      legs = listOf(json['legs'], RouteLeg.fromJson);

  final double distanceMeters;
  final double durationSeconds;

  /// The line to draw.
  final List<GeoPoint> points;
  final List<RouteLeg> legs;
}

class DirectionsResult {
  DirectionsResult.fromJson(Json json)
    : routes = listOf(json['routes'], OamRoute.fromJson),
      engine = json['engine'] as String? ?? '',
      language = json['language'] as String?;

  /// Best one first.
  final List<OamRoute> routes;
  final String engine;

  /// Language of the instructions, set by `navigation()`.
  final String? language;
}

class EtaResult {
  EtaResult.fromJson(Json json)
    : mode = _mode(json['mode']),
      distanceMeters = _double(json['distanceMeters'])!,
      durationSeconds = _double(json['durationSeconds'])!,
      departAt = DateTime.parse(json['departAt'] as String),
      arriveAt = DateTime.parse(json['arriveAt'] as String),
      trafficAware = json['trafficAware'] as bool,
      engine = json['engine'] as String;

  final TransportMode? mode;
  final double distanceMeters;
  final double durationSeconds;
  final DateTime departAt;
  final DateTime arriveAt;
  final bool trafficAware;
  final String engine;
}

List<List<double?>> _table(Object? raw) => [
  for (final row in raw as List<dynamic>)
    [for (final cell in row as List<dynamic>) _double(cell)],
];

class MatrixResult {
  MatrixResult.fromJson(Json json)
    : mode = _mode(json['mode']),
      origins = listOf(json['origins'], GeoPoint.fromJson),
      destinations = listOf(json['destinations'], GeoPoint.fromJson),
      durations = _table(json['durations']),
      distances = _table(json['distances']),
      engine = json['engine'] as String;

  final TransportMode? mode;
  final List<GeoPoint> origins;

  /// The origins again when no destination was given.
  final List<GeoPoint> destinations;

  /// `durations[i][j]`: seconds from origin i to destination j; null without a road.
  final List<List<double?>> durations;

  /// Same indices, in metres.
  final List<List<double?>> distances;
  final String engine;
}

class MatchedPoint {
  MatchedPoint.fromJson(Json json)
    : location = GeoPoint.fromJson(json['location'] as Json),
      offsetMeters = _double(json['offsetMeters']),
      streetName = json['streetName'] as String?,
      sourceIndex = json['sourceIndex'] as int;

  final GeoPoint location;
  final double? offsetMeters;
  final String? streetName;

  /// Index of the point sent.
  final int sourceIndex;
}

class MatchedSegment {
  MatchedSegment.fromJson(Json json)
    : points = _line(json['geometry']),
      distanceMeters = _double(json['distanceMeters'])!,
      confidence = _double(json['confidence']);

  final List<GeoPoint> points;
  final double distanceMeters;
  final double? confidence;
}

class MapMatchResult {
  MapMatchResult.fromJson(Json json)
    : points = listOf(json['points'], MatchedPoint.fromJson),
      segments = listOf(json['segments'], MatchedSegment.fromJson),
      distanceMeters = _double(json['distanceMeters'])!,
      confidence = _double(json['confidence']),
      engine = json['engine'] as String;

  final List<MatchedPoint> points;

  /// One entry per continuous stretch: a GPS gap splits the track.
  final List<MatchedSegment> segments;
  final double distanceMeters;
  final double? confidence;
  final String engine;
}

class OptimizeResult {
  OptimizeResult.fromJson(Json json)
    : route = OamRoute.fromJson(json['route'] as Json),
      waypointOrder = (json['waypointOrder'] as List<dynamic>).cast<int>(),
      waypoints = [
        for (final item in json['waypoints'] as List<dynamic>)
          (
            inputIndex: (item as Json)['inputIndex'] as int,
            tripIndex: item['tripIndex'] as int,
            location: GeoPoint.fromJson(item['location'] as Json),
            name: item['name'] as String?,
          ),
      ],
      engine = json['engine'] as String;

  final OamRoute route;

  /// Indices of the points sent, in the order to visit them.
  final List<int> waypointOrder;
  final List<({int inputIndex, int tripIndex, GeoPoint location, String? name})>
  waypoints;
  final String engine;
}

/// A driver of `optimizeFleet()`.
class FleetVehicle {
  const FleetVehicle({
    required this.id,
    required this.start,
    this.end,
    this.openEnd,
    this.capacity,
    this.maxStops,
    this.availableFrom,
    this.availableUntil,
  });

  final String id;
  final GeoPoint start;

  /// Back to [start] when null.
  final GeoPoint? end;

  /// The tour ends at its last stop.
  final bool? openEnd;

  /// In the unit of [FleetStop.demand]: parcels, kilos…
  final num? capacity;
  final int? maxStops;

  /// Leaves at this moment; at `departureTime` when null.
  final DateTime? availableFrom;
  final DateTime? availableUntil;
}

class FleetStop {
  const FleetStop({
    required this.id,
    required this.at,
    this.demand,
    this.serviceTime,
    this.notBefore,
    this.notAfter,
  });

  final String id;
  final GeoPoint at;
  final num? demand;

  /// Time spent on the spot.
  final Duration? serviceTime;

  /// Not served before; the vehicle waits.
  final DateTime? notBefore;
  final DateTime? notAfter;
}

class FleetTourStop {
  FleetTourStop.fromJson(Json json)
    : stop = json['stop'] as String,
      arrival = DateTime.parse(json['arrival'] as String),
      serviceStart = DateTime.parse(json['serviceStart'] as String),
      departure = DateTime.parse(json['departure'] as String),
      waitingSeconds = _double(json['waitingSeconds'])!;

  final String stop;
  final DateTime arrival;

  /// Later than [arrival] when the vehicle waits for `notBefore`.
  final DateTime serviceStart;
  final DateTime departure;
  final double waitingSeconds;
}

class FleetTour {
  FleetTour.fromJson(Json json)
    : vehicle = json['vehicle'] as String,
      stops = listOf(json['stops'], FleetTourStop.fromJson),
      load = _double(json['load'])!,
      departure = DateTime.parse(json['departure'] as String),
      end = DateTime.parse(json['end'] as String),
      durationSeconds = _double(json['durationSeconds'])!,
      travelSeconds = _double(json['travelSeconds'])!,
      distanceMeters = _double(json['distanceMeters'])!,
      points = json['geometry'] == null ? const [] : _line(json['geometry']);

  final String vehicle;
  final List<FleetTourStop> stops;

  /// Sum of the `demand` carried.
  final double load;
  final DateTime departure;
  final DateTime end;

  /// From departure to end, waits and time on the spot included.
  final double durationSeconds;
  final double travelSeconds;
  final double distanceMeters;

  /// The line to draw; empty with `withLines: false`.
  final List<GeoPoint> points;
}

class FleetResult {
  FleetResult.fromJson(Json json)
    : tours = listOf(json['tours'], FleetTour.fromJson),
      unassigned = [
        for (final item in json['unassigned'] as List<dynamic>)
          (
            stop: (item as Json)['stop'] as String,
            reason: item['reason'] as String,
          ),
      ],
      unusedVehicles = (json['unusedVehicles'] as List<dynamic>).cast<String>(),
      distanceMeters = _double((json['totals'] as Json)['distanceMeters'])!,
      travelSeconds = _double((json['totals'] as Json)['travelSeconds'])!,
      durationSeconds = _double((json['totals'] as Json)['durationSeconds'])!,
      engine = json['engine'] as String;

  /// Vehicles with at least one stop.
  final List<FleetTour> tours;

  /// `UNREACHABLE`: no road. `CAPACITY`: heavier than any vehicle can take.
  /// `TIME`: nobody can be there in time. `NO_ROOM`: the vehicles are full.
  final List<({String stop, String reason})> unassigned;
  final List<String> unusedVehicles;

  /// Totals of every tour.
  final double distanceMeters;
  final double travelSeconds;
  final double durationSeconds;
  final String engine;
}

class NearestResult {
  NearestResult.fromJson(Json json)
    : points = [
        for (final item in json['points'] as List<dynamic>)
          (
            location: GeoPoint.fromJson((item as Json)['location'] as Json),
            distanceMeters: _double(item['distanceMeters'])!,
            name: item['name'] as String?,
          ),
      ],
      engine = json['engine'] as String;

  final List<({GeoPoint location, double distanceMeters, String? name})> points;
  final String engine;
}

/// What can be reached within [minutes].
class Isochrone {
  Isochrone.fromJson(Json json)
    : minutes = _double((json['properties'] as Json)['minutes'])!,
      mode = _mode((json['properties'] as Json)['mode']),
      reachable = (json['properties'] as Json)['reachable'] as bool,
      rings = switch (json['geometry']) {
        {'coordinates': final Object coordinates} => _rings(coordinates),
        _ => const [],
      };

  final double minutes;
  final TransportMode? mode;
  final bool reachable;

  /// The outline, then its holes; empty when nothing can be reached.
  final List<List<GeoPoint>> rings;
}

// ── Maps and service ────────────────────────────────────────────────────────

class OfflinePack {
  OfflinePack.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      countryCode = json['countryCode'] as String?,
      bounds = GeoBounds.fromJson(json['bbox'] as List<dynamic>),
      maxZoom = _double(json['maxzoom'])!,
      sizeBytes = json['sizeBytes'] as int,
      sha256 = json['sha256'] as String,
      createdAt = DateTime.parse(json['createdAt'] as String),
      searchSizeBytes = (json['search'] as Json?)?['sizeBytes'] as int?,
      searchSha256 = (json['search'] as Json?)?['sha256'] as String?;

  final String id;
  final String name;
  final String? countryCode;
  final GeoBounds bounds;
  final double maxZoom;
  final int sizeBytes;
  final String sha256;
  final DateTime createdAt;

  /// SQLite search database; null for packs built before it existed.
  final int? searchSizeBytes;
  final String? searchSha256;
}

class MapStyleInfo {
  MapStyleInfo.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      description = json['description'] as String? ?? '',
      url = json['url'] as String;

  final String id;
  final String name;
  final String description;
  final String url;
}

class MapMetadata {
  MapMetadata.fromJson(Json json)
    : tiles = (json['basemap'] as Json)['tiles'] as String,
      provider = (json['basemap'] as Json)['provider'] as String,
      schema = (json['basemap'] as Json)['schema'] as String,
      maxZoom = _double((json['basemap'] as Json)['maxzoom'])!,
      version = (json['basemap'] as Json)['version'] as String?,
      bounds = switch ((json['basemap'] as Json)['bbox']) {
        final List<dynamic> bbox => GeoBounds.fromJson(bbox),
        _ => null,
      },
      boundaryTiles = (json['overlay'] as Json)['tiles'] as String,
      glyphs = json['glyphs'] as String,
      sprites = json['sprites'] as String,
      countries = ((json['coverage'] as Json)['countries'] as List<dynamic>)
          .cast<String>();

  /// URL template with `{z}`, `{x}` and `{y}`.
  final String tiles;

  /// `oam` or `protomaps`.
  final String provider;
  final String schema;
  final double maxZoom;

  /// Null until the first basemap is built.
  final String? version;
  final GeoBounds? bounds;

  /// Administrative boundaries, as a URL template.
  final String boundaryTiles;
  final String glyphs;
  final String sprites;

  /// ISO codes of the countries served.
  final List<String> countries;
}

/// What this server can do.
class Capabilities {
  Capabilities.fromJson(Json json)
    : version = json['version'] as String,
      features = (json['features'] as Json).map(
        (key, value) => MapEntry(key, value == true),
      ),
      modes = json['modes'] == null
          ? null
          : [for (final raw in json['modes'] as List<dynamic>) ?_mode(raw)];

  final String version;
  final Map<String, bool> features;

  /// Travel modes with an engine of their own; null on older servers.
  final List<TransportMode>? modes;

  /// False only when the operator switched the feature off.
  bool has(String feature) => features[feature] != false;
}
