import 'dart:math';

import 'package:flutter/widgets.dart';
import 'package:maplibre_gl_platform_interface/maplibre_gl_platform_interface.dart';

/// Stands for the native map: keeps what was drawn, by source and layer.
class FakeMap extends MapLibrePlatform {
  static FakeMap install() {
    final map = FakeMap();
    MapLibrePlatform.createInstance = () => map;
    return map;
  }

  final Map<String, Map<String, dynamic>> sources = {};
  final List<String> layers = [];
  final Set<String> images = {};
  int cameraMoves = 0;

  List<Object?> idsIn(String source) => [
    for (final feature in sources[source]!['features'] as List)
      (feature as Map)['id'],
  ];

  List<Map<String, dynamic>> propertiesIn(String source) => [
    for (final feature in sources[source]!['features'] as List)
      (feature as Map)['properties'] as Map<String, dynamic>,
  ];

  /// A new style forgets everything drawn on the previous one.
  Future<void> loadStyle() async {
    sources.clear();
    layers.clear();
    images.clear();
    onMapStyleLoadedPlatform(null);
  }

  void tap(String layer, String id) => onFeatureTappedPlatform({
    'point': const Point<double>(0, 0),
    'latLng': const LatLng(12, -8),
    'id': id,
    'layerId': layer,
  });

  @override
  Widget buildView(
    Map<String, dynamic> creationParams,
    OnPlatformViewCreatedCallback onPlatformViewCreated,
    Object? gestureRecognizers,
  ) => _View(onPlatformViewCreated);

  @override
  Future<void> addGeoJsonSource(
    String sourceId,
    Map<String, dynamic> geojson, {
    String? promoteId,
  }) async => sources[sourceId] = geojson;

  @override
  Future<void> setGeoJsonSource(
    String sourceId,
    Map<String, dynamic> geojson,
  ) async {
    if (!sources.containsKey(sourceId)) throw StateError('no source $sourceId');
    sources[sourceId] = geojson;
  }

  @override
  Future<bool?> animateCamera(
    CameraUpdate cameraUpdate, {
    Duration? duration,
  }) async {
    cameraMoves++;
    return true;
  }

  @override
  Future<CameraPosition?> updateMapOptions(
    Map<String, dynamic> optionsUpdate,
  ) async => null;

  @override
  Future<LatLngBounds> getVisibleRegion() async => LatLngBounds(
    southwest: const LatLng(12.6, -8.1),
    northeast: const LatLng(12.7, -7.9),
  );

  /// Every other call does nothing, except that layers are counted.
  @override
  dynamic noSuchMethod(Invocation invocation) {
    final name = invocation.memberName.toString();
    if (RegExp('add(Fill|Line|Circle|Symbol)Layer').hasMatch(name)) {
      layers.add(invocation.positionalArguments[1] as String);
    }
    if (name.contains('addImage')) {
      images.add(invocation.positionalArguments[0] as String);
    }
    return Future<void>.value();
  }
}

class _View extends StatefulWidget {
  const _View(this.onCreated);

  final OnPlatformViewCreatedCallback onCreated;

  @override
  State<_View> createState() => _ViewState();
}

class _ViewState extends State<_View> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => widget.onCreated(0));
  }

  @override
  Widget build(BuildContext context) => const SizedBox.expand();
}
