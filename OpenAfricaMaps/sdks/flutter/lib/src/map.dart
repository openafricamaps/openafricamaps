import 'dart:async';

import 'package:flutter/foundation.dart' show listEquals;
import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';
import 'package:pointer_interceptor/pointer_interceptor.dart';
import 'package:url_launcher/url_launcher.dart';

import 'client.dart';
import 'models.dart';

/// [white], [grayscale] and [black] need a Protomaps basemap: see `mapStyles()`.
enum OamMapTheme {
  light,
  dark,
  white,
  grayscale,
  black;

  bool get isDark => this == dark || this == black;
}

/// A point on the map.
@immutable
class OamMarker {
  const OamMarker({
    required this.id,
    required this.point,
    this.label,
    this.color = const Color(0xFFC4502A),
    this.radius = 8,
  });

  /// Unique on the map.
  final String id;
  final GeoPoint point;

  /// Written under the point.
  final String? label;
  final Color color;
  final double radius;

  @override
  bool operator ==(Object other) =>
      other is OamMarker &&
      other.id == id &&
      other.point == point &&
      other.label == label &&
      other.color == color &&
      other.radius == radius;

  @override
  int get hashCode => Object.hash(id, point, label, color, radius);
}

/// A line on the map, such as `OamRoute.points`.
@immutable
class OamLine {
  const OamLine({
    required this.id,
    required this.points,
    this.color = const Color(0xFFC4502A),
    this.width = 6,
  });

  final String id;
  final List<GeoPoint> points;
  final Color color;
  final double width;

  @override
  bool operator ==(Object other) =>
      other is OamLine &&
      other.id == id &&
      listEquals(other.points, points) &&
      other.color == color &&
      other.width == width;

  @override
  int get hashCode => Object.hash(id, points.length, color, width);
}

/// A filled zone, such as `Isochrone.rings`: an outline, then its holes.
@immutable
class OamZone {
  const OamZone({
    required this.id,
    required this.rings,
    this.color = const Color(0xFFC4502A),
    this.opacity = 0.2,
  });

  final String id;
  final List<List<GeoPoint>> rings;
  final Color color;
  final double opacity;

  @override
  bool operator ==(Object other) =>
      other is OamZone &&
      other.id == id &&
      other.rings.length == rings.length &&
      rings.indexed.every(
        (ring) => listEquals(ring.$2, other.rings[ring.$1]),
      ) &&
      other.color == color &&
      other.opacity == opacity;

  @override
  int get hashCode => Object.hash(id, rings.length, color, opacity);
}

/// Moves the camera of an [OamMap].
class OamMapController {
  OamMapController._(this.maplibre);

  /// The controller of the `maplibre_gl` package, for what is missing here.
  final MapLibreMapController maplibre;

  /// [bearing] is the heading at the top of the screen, in degrees.
  Future<void> moveTo(
    GeoPoint point, {
    double zoom = 15,
    double bearing = 0,
    double tilt = 0,
    Duration duration = const Duration(milliseconds: 600),
  }) => _move(
    CameraUpdate.newCameraPosition(
      CameraPosition(
        target: point._latLng,
        zoom: zoom,
        bearing: bearing,
        tilt: tilt,
      ),
    ),
    duration,
  );

  /// Shows all of [points], away from the edges by [padding].
  Future<void> fit(
    Iterable<GeoPoint> points, {
    EdgeInsets padding = const EdgeInsets.all(48),
    Duration duration = const Duration(milliseconds: 600),
  }) async {
    if (points.isEmpty) return;
    final bounds = GeoBounds.around(points);
    if (bounds.west == bounds.east && bounds.south == bounds.north) {
      return moveTo(points.first, duration: duration);
    }
    return _move(
      CameraUpdate.newLatLngBounds(
        LatLngBounds(
          southwest: LatLng(bounds.south, bounds.west),
          northeast: LatLng(bounds.north, bounds.east),
        ),
        left: padding.left,
        top: padding.top,
        right: padding.right,
        bottom: padding.bottom,
      ),
      duration,
    );
  }

  Future<void> zoomBy(double levels) =>
      _move(CameraUpdate.zoomBy(levels), const Duration(milliseconds: 250));

  /// What the screen shows.
  Future<GeoBounds> visibleBounds() async {
    final region = await maplibre.getVisibleRegion();
    return GeoBounds(
      west: region.southwest.longitude,
      south: region.southwest.latitude,
      east: region.northeast.longitude,
      north: region.northeast.latitude,
    );
  }

  Future<void> _move(CameraUpdate update, Duration duration) async {
    if (maplibre.isDisposed) return;
    await maplibre.animateCamera(update, duration: duration);
  }
}

/// The OpenAfricaMaps map, on Android, iOS and the web.
///
/// Describe what it shows and rebuild it to change it:
///
/// ```dart
/// OamMap(
///   client: oam,
///   center: const GeoPoint(12.6392, -8.0028),
///   markers: [for (final place in places) OamMarker(id: place.id, point: place.location)],
///   lines: [if (route != null) OamLine(id: 'route', points: route.points)],
///   onMarkerTap: (marker) => open(marker.id),
/// )
/// ```
///
/// On the web, wrap the widgets laid over it in a `PointerInterceptor`, so that
/// the map does not receive their taps.
class OamMap extends StatefulWidget {
  const OamMap({
    super.key,
    required this.client,
    required this.center,
    this.zoom = 13,
    this.theme = OamMapTheme.light,
    this.lang,
    this.style,
    this.markers = const [],
    this.lines = const [],
    this.zones = const [],
    this.position,
    this.positionColor = const Color(0xFF2563EB),
    this.showCredits = true,
    this.onReady,
    this.onTap,
    this.onLongPress,
    this.onMarkerTap,
    this.onUserMove,
  });

  final OamClient client;

  /// [center] and [zoom] apply when the map opens; then use the controller.
  final GeoPoint center;
  final double zoom;
  final OamMapTheme theme;

  /// Language of the names on the map, e.g. `fr`.
  final String? lang;

  /// A MapLibre style, as JSON, shown instead of the one of the server: the
  /// result of `OfflineArea.style()` for a map without a network. [theme] still
  /// chooses the colours of what is drawn over it.
  final String? style;
  final List<OamMarker> markers;
  final List<OamLine> lines;
  final List<OamZone> zones;

  /// Where the user is, drawn as a dot. The map does not read the GPS itself.
  final GeoPoint? position;
  final Color positionColor;

  /// The licence of the map data requires its credits to stay visible. Set this
  /// to false only to show [OamCredits] elsewhere, clear of your own widgets.
  final bool showCredits;
  final ValueChanged<OamMapController>? onReady;
  final ValueChanged<GeoPoint>? onTap;

  /// On the web it is a double click, or a double tap.
  final ValueChanged<GeoPoint>? onLongPress;
  final ValueChanged<OamMarker>? onMarkerTap;

  /// The user moved the map by hand: stop following their position.
  final VoidCallback? onUserMove;

  /// On the web, loads the map engine from your own site instead of the unpkg
  /// CDN. Call it before the first map; it does nothing on Android and iOS.
  ///
  /// [folder] holds `maplibre-gl.mjs`, `maplibre-gl-shared.mjs`,
  /// `maplibre-gl-worker.mjs` and `maplibre-gl.css`, from the `dist` directory
  /// of the npm package `maplibre-gl`, version 6.16.0. A relative address starts
  /// from the page: `OamMap.webEngineFolder('maplibre')`.
  static void webEngineFolder(String folder) {
    final base = Uri.base.resolve(folder.endsWith('/') ? folder : '$folder/');
    MapLibreMap.webLibrarySource = MapLibreJsSource.urls(
      scriptUrl: base.resolve('maplibre-gl.mjs').toString(),
      styleUrl: base.resolve('maplibre-gl.css').toString(),
    );
  }

  @override
  State<OamMap> createState() => _OamMapState();
}

const _zones = 'oam-sdk-zones';
const _lines = 'oam-sdk-lines';
const _markers = 'oam-sdk-markers';
const _position = 'oam-sdk-position';

class _OamMapState extends State<OamMap> {
  MapLibreMapController? _map;

  /// False while a style loads: the drawings of the previous one are gone.
  bool _styleReady = false;
  bool _announced = false;

  /// Changes with every style: a drawing started for another one stops.
  int _style = 0;

  @override
  void didUpdateWidget(OamMap old) {
    super.didUpdateWidget(old);
    if (old.theme != widget.theme ||
        old.lang != widget.lang ||
        old.style != widget.style ||
        old.client != widget.client) {
      _styleReady = false;
      _style++;
      return;
    }
    if (!_styleReady) return;
    if (!listEquals(old.zones, widget.zones)) _set(_zones, _zoneData());
    if (!listEquals(old.lines, widget.lines)) _set(_lines, _lineData());
    if (!listEquals(old.markers, widget.markers)) _set(_markers, _markerData());
    if (old.position != widget.position ||
        old.positionColor != widget.positionColor) {
      _set(_position, _positionData());
    }
  }

  void _set(String source, Map<String, dynamic> data) {
    final map = _map;
    if (map == null || map.isDisposed) return;
    unawaited(map.setGeoJsonSource(source, data));
  }

  Future<void> _draw() async {
    final map = _map;
    if (map == null) return;
    final style = ++_style;
    final outline = widget.theme.isDark ? '#16110F' : '#FFFFFF';
    final text = widget.theme.isDark ? '#EDE6E4' : '#241C19';
    final steps = <Future<void> Function()>[
      () => map.addGeoJsonSource(_zones, _zoneData()),
      () => map.addGeoJsonSource(_lines, _lineData()),
      () => map.addGeoJsonSource(_markers, _markerData()),
      () => map.addGeoJsonSource(_position, _positionData()),
      () => map.addFillLayer(
        _zones,
        _zones,
        const FillLayerProperties(
          fillColor: ['get', 'color'],
          fillOpacity: ['get', 'opacity'],
        ),
        enableInteraction: false,
      ),
      () => map.addLineLayer(
        _zones,
        '$_zones-outline',
        const LineLayerProperties(lineColor: ['get', 'color'], lineWidth: 2),
        enableInteraction: false,
      ),
      () => map.addLineLayer(
        _lines,
        '$_lines-outline',
        LineLayerProperties(
          lineColor: outline,
          lineWidth: const [
            '+',
            ['get', 'width'],
            4,
          ],
          lineCap: 'round',
          lineJoin: 'round',
        ),
        enableInteraction: false,
      ),
      () => map.addLineLayer(
        _lines,
        _lines,
        const LineLayerProperties(
          lineColor: ['get', 'color'],
          lineWidth: ['get', 'width'],
          lineCap: 'round',
          lineJoin: 'round',
        ),
        enableInteraction: false,
      ),
      () => map.addCircleLayer(
        _markers,
        _markers,
        CircleLayerProperties(
          circleColor: const ['get', 'color'],
          circleRadius: const ['get', 'radius'],
          circleStrokeColor: outline,
          circleStrokeWidth: 2.5,
        ),
      ),
      () => map.addSymbolLayer(
        _markers,
        '$_markers-label',
        SymbolLayerProperties(
          textField: const ['get', 'label'],
          textFont: const ['Noto Sans Medium'],
          textSize: 13,
          textAnchor: 'top',
          textOffset: const [0, 0.9],
          textOptional: true,
          textColor: text,
          textHaloColor: outline,
          textHaloWidth: 1.5,
        ),
        enableInteraction: false,
      ),
      () => map.addCircleLayer(
        _position,
        '$_position-halo',
        const CircleLayerProperties(
          circleColor: ['get', 'color'],
          circleRadius: 18,
          circleOpacity: 0.2,
        ),
        enableInteraction: false,
      ),
      () => map.addCircleLayer(
        _position,
        _position,
        const CircleLayerProperties(
          circleColor: ['get', 'color'],
          circleRadius: 7,
          circleStrokeColor: '#FFFFFF',
          circleStrokeWidth: 3,
        ),
        enableInteraction: false,
      ),
    ];
    for (final step in steps) {
      if (!mounted || map.isDisposed || style != _style) return;
      await step();
    }
    if (!mounted || style != _style) return;
    _styleReady = true;
    // The widget may have changed while the layers were being added.
    _set(_zones, _zoneData());
    _set(_lines, _lineData());
    _set(_markers, _markerData());
    _set(_position, _positionData());
    if (!_announced) {
      _announced = true;
      widget.onReady?.call(OamMapController._(map));
    }
  }

  void _onCreated(MapLibreMapController map) {
    _map = map;
    map.onFeatureTapped.add((_, _, id, layer, _) {
      if (layer != _markers) return;
      for (final marker in widget.markers) {
        if (marker.id == id) return widget.onMarkerTap?.call(marker);
      }
    });
  }

  Map<String, dynamic> _zoneData() => _collection([
    for (final zone in widget.zones)
      if (zone.rings.isNotEmpty)
        _feature(
          zone.id,
          'Polygon',
          [
            for (final ring in zone.rings)
              [for (final point in ring) pointToGeoJson(point)],
          ],
          {'color': _hex(zone.color), 'opacity': zone.opacity},
        ),
  ]);

  Map<String, dynamic> _lineData() => _collection([
    for (final line in widget.lines)
      if (line.points.length > 1)
        _feature(
          line.id,
          'LineString',
          [for (final point in line.points) pointToGeoJson(point)],
          {'color': _hex(line.color), 'width': line.width},
        ),
  ]);

  Map<String, dynamic> _markerData() => _collection([
    for (final marker in widget.markers)
      _feature(marker.id, 'Point', pointToGeoJson(marker.point), {
        'color': _hex(marker.color),
        'radius': marker.radius,
        'label': marker.label ?? '',
      }),
  ]);

  Map<String, dynamic> _positionData() => _collection([
    if (widget.position case final point?)
      _feature('position', 'Point', pointToGeoJson(point), {
        'color': _hex(widget.positionColor),
      }),
  ]);

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      MapLibreMap(
        styleString:
            widget.style ??
            widget.client.styleUrl(widget.theme.name, widget.lang),
        initialCameraPosition: CameraPosition(
          target: widget.center._latLng,
          zoom: widget.zoom,
        ),
        onMapCreated: _onCreated,
        onStyleLoadedCallback: () => unawaited(_draw()),
        onMapClick: (_, at) => widget.onTap?.call(at._point),
        onMapLongClick: (_, at) => widget.onLongPress?.call(at._point),
        onCameraMoveStarted: (reason) {
          if (reason == CameraMoveReason.gesture) widget.onUserMove?.call();
        },
        annotationOrder: const [],
        compassEnabled: false,
        // Replaced by the credits below, which look the same everywhere.
        attributionEnabled: false,
      ),
      if (widget.showCredits)
        Align(
          alignment: AlignmentDirectional.bottomStart,
          child: SafeArea(
            minimum: const EdgeInsets.all(8),
            child: OamCredits(client: widget.client, dark: widget.theme.isDark),
          ),
        ),
    ],
  );
}

/// Who made the map; a tap opens the licences. See [OamMap.showCredits].
class OamCredits extends StatelessWidget {
  const OamCredits({super.key, required this.client, this.dark = false});

  final OamClient client;
  final bool dark;

  @override
  Widget build(BuildContext context) {
    final ink = dark ? const Color(0xFFEDE6E4) : const Color(0xFF241C19);
    return PointerInterceptor(
      child: Material(
        color: dark ? const Color(0xDB16110F) : const Color(0xE6FFFCF7),
        borderRadius: BorderRadius.circular(6),
        child: InkWell(
          borderRadius: BorderRadius.circular(6),
          onTap: () => unawaited(_open()),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            child: Text(
              '© OpenStreetMap · OpenAfricaMaps',
              style: TextStyle(fontSize: 11, color: ink),
            ),
          ),
        ),
      ),
    );
  }

  /// Page listing the licences and every data source.
  Future<void> _open() async {
    await launchUrl(
      Uri.parse(client.legalUrl),
      mode: LaunchMode.externalApplication,
    );
  }
}

extension on GeoPoint {
  LatLng get _latLng => LatLng(latitude, longitude);
}

extension on LatLng {
  GeoPoint get _point => GeoPoint(latitude, longitude);
}

Map<String, dynamic> _collection(List<Map<String, dynamic>> features) => {
  'type': 'FeatureCollection',
  'features': features,
};

Map<String, dynamic> _feature(
  String id,
  String type,
  List<Object?> coordinates,
  Map<String, Object?> properties,
) => {
  'type': 'Feature',
  'id': id,
  'geometry': {'type': type, 'coordinates': coordinates},
  'properties': properties,
};

String _hex(Color color) =>
    '#${(color.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0')}';
