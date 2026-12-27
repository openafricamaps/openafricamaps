import 'dart:async';
import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:maplibre_gl/maplibre_gl.dart' show SymbolLayerProperties;
import 'package:oam_delivery/data/repositories/places.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:pointer_interceptor/pointer_interceptor.dart';

/// Une cuvette posée sur la carte.
@immutable
class MapMark {
  const MapMark({required this.id, required this.point, required this.motif, this.size = 44, this.label});
  final String id, motif;
  final GeoPoint point;
  final double size;
  final String? label;

  @override
  bool operator ==(Object other) =>
      other is MapMark &&
      other.id == id &&
      other.point == point &&
      other.motif == motif &&
      other.size == size &&
      other.label == label;
  @override
  int get hashCode => Object.hash(id, point, motif, size, label);
}

/// Un véhicule en route : il glisse d'une position à l'autre.
typedef MapVehicle = ({GeoPoint point, double? heading, String motif});

/// La carte de l'application. Elle seule touche `OamMap`.
///
/// Les ronds, les traits et la zone sont ceux du SDK. Ses repères ne savent
/// montrer qu'un rond : les cuvettes sont donc des images posées par-dessus, avec
/// le contrôleur `maplibre` que le SDK laisse ouvert « pour ce qui manque ici ».
/// Si une image échoue, le rond du SDK reste, au même endroit.
class DeliveryMap extends StatefulWidget {
  const DeliveryMap({
    super.key,
    required this.center,
    required this.label,
    this.zoom = 13,
    this.marks = const [],
    this.route = const [],
    this.vehicle,
    this.fit = const [],
    this.padding = const EdgeInsets.all(56),
    this.creditsPadding = const EdgeInsets.all(8),
    this.onPick,
    this.onMark,
    this.onReady,
    this.onUserMove,
  });
  final GeoPoint center;

  /// Ce que la carte montre, pour qui ne la voit pas.
  final String label;
  final double zoom;
  final List<MapMark> marks;
  final List<GeoPoint> route;
  final MapVehicle? vehicle;

  /// Ce qui doit tenir à l'écran. Recadre quand la liste change.
  final List<GeoPoint> fit;
  final EdgeInsets padding, creditsPadding;
  final ValueChanged<GeoPoint>? onPick;
  final ValueChanged<String>? onMark;
  final ValueChanged<OamMapController>? onReady;
  final VoidCallback? onUserMove;

  @override
  State<DeliveryMap> createState() => _DeliveryMapState();
}

const _basins = 'oam-delivery-basins';
const _pixels = 96.0;

class _DeliveryMapState extends State<DeliveryMap> with SingleTickerProviderStateMixin {
  OamMapController? _map;
  final _drawn = <String>{};
  bool _layered = false;
  bool _touched = false;
  Object? _theme;

  late final _glide = AnimationController(vsync: this, duration: const Duration(milliseconds: 950))
    ..addListener(_slide);
  GeoPoint? _from;
  final _vehicle = ValueNotifier<GeoPoint?>(null);
  int _lastFrame = 0;

  @override
  void initState() {
    super.initState();
    _vehicle.value = widget.vehicle?.point;
  }

  @override
  void didUpdateWidget(DeliveryMap old) {
    super.didUpdateWidget(old);
    if (!listEquals(old.marks, widget.marks) || old.vehicle != widget.vehicle) {
      final to = widget.vehicle?.point;
      if (to == null || _vehicle.value == null || MediaQuery.disableAnimationsOf(context)) {
        _vehicle.value = to;
      } else if (to != old.vehicle?.point) {
        _from = _vehicle.value;
        _glide.forward(from: 0);
      }
      unawaited(_paint());
    }
    if (!listEquals(old.fit, widget.fit)) _frame();
  }

  @override
  void dispose() {
    _glide.dispose();
    _vehicle.dispose();
    super.dispose();
  }

  void _slide() {
    final from = _from, to = widget.vehicle?.point;
    if (from == null || to == null) return;
    // Douze images par seconde suffisent à l'œil, et ménagent le téléphone.
    final frame = (_glide.value * 12).floor();
    if (frame == _lastFrame && !_glide.isCompleted) return;
    _lastFrame = frame;
    final t = _glide.value;
    _vehicle.value = GeoPoint(
      from.latitude + (to.latitude - from.latitude) * t,
      from.longitude + (to.longitude - from.longitude) * t,
    );
    unawaited(_paint());
  }

  void _frame() {
    if (widget.fit.isEmpty) return;
    unawaited(_map?.fit(widget.fit, padding: widget.padding));
  }

  Future<void> _ready(OamMapController map) async {
    _map = map;
    _drawn.clear();
    _layered = false;
    _frame();
    widget.onReady?.call(map);
    await _paint();
  }

  Map<String, dynamic> _data() {
    final ratio = kIsWeb ? 2.0 : 1.0;
    Map<String, dynamic> feature(String id, GeoPoint at, String motif, double size, double turn) => {
      'type': 'Feature',
      'id': id,
      'geometry': {
        'type': 'Point',
        'coordinates': [at.longitude, at.latitude],
      },
      'properties': {'motif': motif, 'scale': size / _pixels / ratio, 'turn': turn},
    };
    return {
      'type': 'FeatureCollection',
      'features': [
        for (final mark in widget.marks) feature(mark.id, mark.point, mark.motif, mark.size, 0),
        if ((widget.vehicle, _vehicle.value) case (final vehicle?, final at?))
          feature('vehicle', at, vehicle.motif, 48, vehicle.heading ?? 0),
      ],
    };
  }

  Future<void> _paint() async {
    final map = _map?.maplibre;
    if (map == null || map.isDisposed || !mounted) return;
    final scale = kIsWeb ? 2.0 : MediaQuery.devicePixelRatioOf(context);
    try {
      for (final motif in {...widget.marks.map((mark) => mark.motif), ?widget.vehicle?.motif}) {
        if (!_drawn.add(motif)) continue;
        final image = await _raster(motif, _pixels * scale);
        if (map.isDisposed) return;
        await map.addImage(motif, image);
      }
      if (map.isDisposed || !mounted || map != _map?.maplibre) return;
      if (_layered) return await map.setGeoJsonSource(_basins, _data());
      _layered = true;
      await map.addGeoJsonSource(_basins, _data());
      await map.addSymbolLayer(
        _basins,
        _basins,
        const SymbolLayerProperties(
          iconImage: ['get', 'motif'],
          iconSize: ['get', 'scale'],
          iconRotate: ['get', 'turn'],
          iconRotationAlignment: 'map',
          iconAllowOverlap: true,
          iconIgnorePlacement: true,
        ),
        // Le rond du SDK, dessous, reçoit la touche.
        enableInteraction: false,
      );
    } on Exception catch (error) {
      debugPrint('Cuvettes de la carte : $error');
    }
  }

  static Future<Uint8List> _raster(String motif, double pixels) async {
    final drawing = await vg.loadPicture(SvgAssetLoader('assets/motifs/$motif.svg'), null);
    final recorder = ui.PictureRecorder();
    Canvas(recorder)
      ..scale(pixels / drawing.size.width)
      ..drawPicture(drawing.picture);
    final image = await recorder.endRecording().toImage(pixels.round(), pixels.round());
    drawing.picture.dispose();
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    return bytes!.buffer.asUint8List();
  }

  @override
  Widget build(BuildContext context) {
    final dark = context.isDark;
    final client = PlacesRepository.to.oam;
    if (_theme != dark) {
      // `onReady` ne vient qu'une fois par carte : un autre thème, une autre carte.
      _theme = dark;
      _map = null;
    }
    return Semantics(
      label: widget.label,
      container: true,
      child: Stack(
        fit: StackFit.expand,
        children: [
          ColoredBox(color: context.colors.muted),
          ValueListenableBuilder(
            valueListenable: _vehicle,
            builder: (context, moving, _) => OamMap(
              key: ValueKey(dark),
              client: client,
              center: widget.center,
              zoom: widget.zoom,
              theme: dark ? OamMapTheme.dark : OamMapTheme.light,
              lang: 'fr',
              markers: [
                for (final mark in widget.marks)
                  OamMarker(
                    id: mark.id,
                    point: mark.point,
                    label: mark.label,
                    color: context.colors.rim,
                    radius: max(8, mark.size / 2 - 3),
                  ),
              ],
              lines: [
                if (widget.route.length > 1)
                  OamLine(id: 'route', points: widget.route, color: context.scheme.primary, width: 5),
              ],
              position: moving,
              positionColor: context.colors.leaf,
              showCredits: false,
              onReady: (map) => unawaited(_ready(map)),
              onTap: widget.onPick,
              onMarkerTap: (mark) => widget.onMark?.call(mark.id),
              onUserMove: () {
                if (!_touched) setState(() => _touched = true);
                widget.onUserMove?.call();
              },
            ),
          ),
          Positioned(
            left: widget.creditsPadding.left,
            bottom: widget.creditsPadding.bottom,
            child: OamCredits(client: client, dark: dark, compact: _touched),
          ),
        ],
      ),
    );
  }
}

/// Sur le web, la carte est une vraie page HTML : sans cet écran, elle reçoit
/// les touches destinées à ce qui est posé dessus.
class OnMap extends StatelessWidget {
  const OnMap({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => PointerInterceptor(child: child);
}
