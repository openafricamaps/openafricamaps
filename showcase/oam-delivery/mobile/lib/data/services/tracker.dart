import 'dart:async';
import 'dart:math';

import 'package:get/get.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/data/services/gps.dart';
import 'package:oam_delivery/data/services/live.dart';
import 'package:openafricamaps/openafricamaps.dart' show GeoPoint, RouteDrive;

/// Suit le livreur en service et envoie ses positions. Sans réseau, elles
/// attendent ici et partent ensemble : le trajet reste complet.
class Tracker extends GetxService {
  static Tracker get to => Get.find();

  final fix = Rxn<Fix>();
  final problem = Rxn<GpsException>();

  /// Vrai quand le trajet est joué, et non mesuré. L'écran l'écrit.
  final simulated = false.obs;

  final _buffer = <Fix>[];
  StreamSubscription<Fix>? _watch;
  Timer? _sender, _drive;
  bool _sending = false;

  static const _mostKept = 1200;
  static const _batch = 200;

  bool get running => _sender != null;

  Future<void> start() async {
    if (running) return;
    _sender = Timer.periodic(const Duration(seconds: 2), (_) => send());
    await listen();
  }

  Future<void> listen() async {
    await _watch?.cancel();
    _watch = null;
    try {
      await Gps.to.allow();
      await Gps.to.allowNotice();
      if (!running) return;
      problem.value = null;
      _watch = Gps.to.watch().listen((at) {
        if (!simulated.value) _add(at);
      }, onError: (Object _) => problem.value = const GpsException('Le GPS ne répond plus.', settings: true));
    } on GpsException catch (error) {
      problem.value = error;
    }
  }

  void _add(Fix at) {
    fix.value = at;
    _buffer.add(at);
    if (_buffer.length > _mostKept) _buffer.removeRange(0, _buffer.length - _mostKept);
  }

  Future<void> send() async {
    if (_sending || _buffer.isEmpty) return;
    _sending = true;
    final points = _buffer.take(_batch).toList();
    final Json batch = {
      'sentAt': DateTime.now().millisecondsSinceEpoch,
      'points': [
        for (final at in points)
          {
            ...at.point.toJson(),
            'heading': at.heading,
            'speed': at.speed == null ? null : min(at.speed!, 70),
            'accuracy': at.accuracy,
            'at': at.at.millisecondsSinceEpoch,
          },
      ],
    };
    try {
      if (!await Live.to.sendPositions(batch)) await CourierRepository.positions(batch);
      _buffer.removeRange(0, min(points.length, _buffer.length));
    } on ApiException catch (error) {
      // Refusé pour de bon : le garder bloquerait la suite.
      if (error.status == 400) _buffer.removeRange(0, min(points.length, _buffer.length));
    } on OfflineException {
      // Le prochain passage réessaiera, avec les nouvelles.
    } finally {
      _sending = false;
    }
  }

  /// Joue un trajet sur la vraie route, sans bouger. Pour les comptes de
  /// démonstration : l'écran affiche « Simulation » tant qu'il dure.
  void drive(List<GeoPoint> points, {double metersPerSecond = 14}) {
    if (points.length < 2) return;
    _drive?.cancel();
    simulated.value = true;
    final route = RouteDrive(points);
    var along = 0.0;
    void step() {
      final (:point, :heading) = route.at(along);
      _add((point: point, heading: heading, speed: metersPerSecond, accuracy: 5, at: DateTime.now()));
      if (along >= route.lengthMeters) return _drive?.cancel();
      along = min(along + metersPerSecond, route.lengthMeters);
    }

    step();
    _drive = Timer.periodic(const Duration(seconds: 1), (_) => step());
  }

  void park() {
    _drive?.cancel();
    _drive = null;
    simulated.value = false;
  }

  Future<void> stop() async {
    park();
    _sender?.cancel();
    _sender = null;
    await _watch?.cancel();
    _watch = null;
    await send();
  }
}
