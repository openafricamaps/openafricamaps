import 'package:flutter/widgets.dart';
import 'package:maplibre_gl_platform_interface/maplibre_gl_platform_interface.dart';

/// Tient lieu de carte native : retient ce qu'on y dessine.
class FakeMap extends MapLibrePlatform {
  static FakeMap install() {
    final map = FakeMap();
    MapLibrePlatform.createInstance = () => map;
    return map;
  }

  final sources = <String, Map<String, dynamic>>{};
  final images = <String>{};
  int cameraMoves = 0;

  @override
  Widget buildView(
    Map<String, dynamic> creationParams,
    OnPlatformViewCreatedCallback onPlatformViewCreated,
    Object? gestureRecognizers,
  ) => _View(onPlatformViewCreated);

  @override
  Future<void> addGeoJsonSource(String sourceId, Map<String, dynamic> geojson, {String? promoteId}) async =>
      sources[sourceId] = geojson;

  @override
  Future<void> setGeoJsonSource(String sourceId, Map<String, dynamic> geojson) async =>
      sources[sourceId] = geojson;

  @override
  Future<bool?> animateCamera(CameraUpdate cameraUpdate, {Duration? duration}) async {
    cameraMoves++;
    return true;
  }

  @override
  Future<CameraPosition?> updateMapOptions(Map<String, dynamic> optionsUpdate) async => null;

  /// Le reste ne fait rien.
  @override
  dynamic noSuchMethod(Invocation invocation) => Future<void>.value();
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
