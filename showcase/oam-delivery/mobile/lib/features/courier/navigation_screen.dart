import 'dart:async';

import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/delivery_map.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/common/widgets/tags.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/data/services/gps.dart';
import 'package:oam_delivery/data/services/outbox.dart';
import 'package:oam_delivery/data/services/tracker.dart';
import 'package:oam_delivery/data/services/voice.dart';
import 'package:oam_delivery/features/courier/courier_controller.dart';
import 'package:oam_delivery/features/courier/guide.dart';
import 'package:oam_delivery/features/courier/notices.dart';
import 'package:oam_delivery/features/courier/stop_screen.dart';
import 'package:oam_delivery/features/courier/turn_arrow.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

/// Le guidage : une plaque de rue qui se lit au guidon, et la carte dessous.
class NavigationScreen extends StatefulWidget {
  const NavigationScreen({super.key, required this.stopId});
  final String stopId;
  @override
  State<NavigationScreen> createState() => _NavigationScreenState();
}

class _NavigationScreenState extends State<NavigationScreen> {
  final _tracker = Tracker.to;
  late final TourStop? _stop = CourierController.to.stops
      .where((stop) => stop.id == widget.stopId)
      .firstOrNull;
  late final Guide? _guide = _stop == null
      ? null
      : Guide(stop: _stop, load: CourierRepository.navigation, say: Voice.to.say);
  Worker? _moves;
  OamMapController? _map;
  Exception? _failure;
  bool _started = false, _following = true, _arriving = false;

  /// Au-delà, la position du téléphone n'est pas en ville : un essai de bureau.
  static const _tooFar = 60000.0;

  bool get _canPlay => Api.to.me.value?.demo ?? false;

  @override
  void initState() {
    super.initState();
    unawaited(WakelockPlus.enable().catchError((Object _) {}));
    _moves = ever(_tracker.fix, (fix) => fix == null ? null : _move(fix));
    WidgetsBinding.instance.addPostFrameCallback((_) => _start());
  }

  @override
  void dispose() {
    _moves?.dispose();
    _guide?.dispose();
    unawaited(Voice.to.hush());
    unawaited(WakelockPlus.disable().catchError((Object _) {}));
    super.dispose();
  }

  Future<void> _start() async {
    final guide = _guide, fix = _tracker.fix.value;
    if (guide == null || fix == null || _started) return;
    if (metersBetween(fix.point, guide.stop.place.point) > _tooFar) return;
    setState(() {
      _started = true;
      _failure = null;
    });
    try {
      await guide.start(fix);
      if (mounted) _look(fix);
    } on Exception catch (error) {
      if (!mounted) return;
      setState(() {
        _failure = error;
        _started = false;
      });
    }
  }

  void _move(Fix fix) {
    if (!_started) {
      if (_failure == null) unawaited(_start());
      return;
    }
    _guide!.move(fix);
    _look(fix);
  }

  /// La caméra regarde devant : la moto reste en bas, la route occupe l'écran.
  void _look(Fix fix) {
    if (!_following) return;
    final state = _guide?.state.value;
    final at = state?.snappedPosition ?? fix.point;
    final heading = fix.heading ?? _heading;
    _heading = heading;
    unawaited(
      _map?.moveTo(
        ahead(at, heading, 90),
        zoom: 16.6,
        bearing: heading,
        tilt: 40,
        duration: const Duration(milliseconds: 900),
      ),
    );
  }

  double _heading = 0;

  /// Joue le trajet sur la vraie route, pour montrer l'application assis.
  void _play() {
    final guide = _guide!;
    if (!_started) {
      // Personne n'est à Bamako dans ce bureau : on part d'un point à côté.
      final from = ahead(guide.stop.place.point, 225, 1200);
      _tracker.simulated.value = true;
      _tracker.fix.value = (point: from, heading: null, speed: 0, accuracy: 5, at: DateTime.now());
      return;
    }
    _tracker.drive(guide.route.toList());
  }

  Future<void> _arrive() async {
    final stop = _guide!.stop;
    setState(() => _arriving = true);
    try {
      _tracker.park();
      await CourierController.to.run(
        FieldStep(
          orderId: stop.orders.first.id,
          action: stop.isPickup ? 'at-pickup' : 'at-door',
          label: 'Arrivée chez ${stop.place.label}',
        ),
      );
      if (!mounted) return;
      unawaited(
        Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => StopScreen(stopId: stop.id))),
      );
    } on ApiException catch (error) {
      if (mounted) tell(context, error.message);
    } finally {
      if (mounted) setState(() => _arriving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final guide = _guide;
    if (guide == null) {
      return const AppPage(
        title: 'Guidage',
        body: EmptyState(motif: 'door', title: 'Cet arrêt n’est plus dans votre tournée'),
      );
    }
    return Scaffold(
      body: Stack(
        children: [
          Positioned.fill(
            child: Obx(() {
              final fix = _tracker.fix.value;
              final state = guide.state.value;
              return DeliveryMap(
                label: 'Carte du guidage vers ${guide.stop.place.label}.',
                center: fix?.point ?? guide.stop.place.point,
                zoom: 15.5,
                marks: [
                  MapMark(
                    id: 'stop',
                    point: guide.stop.place.point,
                    motif: guide.stop.isPickup ? 'sack' : 'door',
                    size: 54,
                  ),
                ],
                route: guide.route.toList(),
                vehicle: fix == null
                    ? null
                    : (
                        point: (state?.isOffRoute ?? false) ? fix.point : state?.snappedPosition ?? fix.point,
                        heading: fix.heading ?? _heading,
                        motif: 'cap',
                      ),
                onReady: (map) {
                  _map = map;
                  if (fix != null && _started) _look(fix);
                },
                onUserMove: () {
                  if (_following) setState(() => _following = false);
                },
                creditsPadding: const EdgeInsets.fromLTRB(12, 0, 0, 172),
              );
            }),
          ),
          SafeArea(
            child: Column(
              children: [
                OnMap(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(8, 8, 8, 0),
                    child: Obx(() => _turn(context, guide)),
                  ),
                ),
                const OnMap(child: CourierNotices()),
                const Spacer(),
                if (!_following)
                  Align(
                    alignment: Alignment.centerRight,
                    child: OnMap(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: EnamelButton(
                          id: 'recenter',
                          label: 'Recentrer',
                          icon: IconsaxPlusLinear.gps,
                          tone: Tone.plain,
                          height: 52,
                          onPressed: () {
                            setState(() => _following = true);
                            final fix = _tracker.fix.value;
                            if (fix != null) _look(fix);
                          },
                        ),
                      ),
                    ),
                  ),
                OnMap(child: Obx(() => _bottom(context, guide))),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _turn(BuildContext context, Guide guide) {
    final ink = context.colors.onPlate;
    final state = guide.state.value;
    final next = state?.nextManeuver;
    final away = state?.distanceToNextManeuverMeters;
    final failure = _failure;
    final fix = _tracker.fix.value;
    final farOff = fix != null && metersBetween(fix.point, guide.stop.place.point) > _tooFar;

    Widget message(String text, {Widget? action}) => Row(
      children: [
        const AppBackButton(),
        const SizedBox(width: 4),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 8),
              Text(text, style: context.text.titleMedium?.copyWith(color: ink)),
              ?action,
              const SizedBox(height: 8),
            ],
          ),
        ),
      ],
    );

    final Widget child;
    if (failure != null) {
      child = message(
        failure is OfflineException
            ? 'Pas de réseau : le trajet ne peut pas être calculé.'
            : failure is ApiException
            ? failure.message
            : 'Le trajet ne peut pas être calculé.',
        action: TextButton.icon(
          onPressed: _start,
          style: TextButton.styleFrom(foregroundColor: ink, padding: EdgeInsets.zero),
          icon: const Icon(IconsaxPlusLinear.refresh, size: 20),
          label: const Text('Réessayer'),
        ),
      );
    } else if (guide.problem.value case final problem?) {
      child = message(problem.message);
    } else if (fix == null) {
      child = message('On cherche votre position…');
    } else if (farOff) {
      child = message('Vous êtes à plus de ${distance(_tooFar)} de cet arrêt : aucun guidage d’ici.');
    } else if (state == null) {
      child = message('Calcul du trajet…');
    } else {
      child = Semantics(
        liveRegion: true,
        identifier: 'turn',
        child: Row(
          children: [
            TurnArrow(next, size: 84),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (away != null && !guide.arrived.value)
                    Text(distance(away), style: context.code(46, color: ink)),
                  const SizedBox(height: 4),
                  Text(
                    guide.arrived.value
                        ? 'Vous y êtes : ${guide.stop.place.label}'
                        : turnWords(next, guide.stop.place.label),
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis,
                    style: context.text.titleMedium?.copyWith(color: ink, fontSize: 19),
                  ),
                ],
              ),
            ),
          ],
        ),
      );
    }
    return Plate(
      padding: failure == null && state != null
          ? const EdgeInsets.fromLTRB(16, 16, 16, 16)
          : const EdgeInsets.fromLTRB(8, 6, 14, 6),
      child: child,
    );
  }

  Widget _bottom(BuildContext context, Guide guide) {
    final state = guide.state.value;
    final voice = Voice.to.on.value;
    final soft = context.scheme.onSurfaceVariant;
    final near = state != null && state.remainingDistanceMeters < 120;
    return Container(
      margin: const EdgeInsets.fromLTRB(8, 0, 8, 8),
      padding: const EdgeInsets.fromLTRB(8, 10, 10, 12),
      constraints: const BoxConstraints(maxWidth: 640),
      decoration: BoxDecoration(
        color: context.scheme.surface,
        borderRadius: BorderRadius.circular(Shape.plate),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              AppBackButton(color: context.scheme.onSurface),
              Expanded(
                child: state == null
                    ? Text(guide.stop.place.label, style: context.text.titleMedium)
                    : Semantics(
                        identifier: 'trip-left',
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              state.remainingDistanceMeters < 30
                                  ? 'Arrivé'
                                  : minutes(state.remainingDurationSeconds),
                              style: context.code(30, color: context.scheme.primary),
                            ),
                            const SizedBox(height: 3),
                            Text(
                              '${distance(state.remainingDistanceMeters)}, ${guide.stop.place.label}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: context.text.bodyMedium?.copyWith(color: soft),
                            ),
                          ],
                        ),
                      ),
              ),
              if (_tracker.simulated.value)
                const Padding(
                  padding: EdgeInsets.only(right: 6),
                  child: DemoTag(text: 'Simulation'),
                )
              else if (_canPlay)
                Named(
                  id: 'play-route',
                  button: true,
                  child: TextButton(onPressed: _play, child: const Text('Simuler')),
                ),
              if (_tracker.simulated.value && _tracker.fix.value?.speed == 0)
                Named(
                  id: 'play-route',
                  button: true,
                  child: TextButton(onPressed: _started ? _play : null, child: const Text('Rouler')),
                ),
              Named(
                id: 'voice',
                button: true,
                child: IconButton(
                  tooltip: voice ? 'Couper la voix' : 'Remettre la voix',
                  onPressed: Voice.to.toggle,
                  style: IconButton.styleFrom(
                    fixedSize: const Size(54, 54),
                    backgroundColor: context.scheme.surfaceContainerHigh,
                  ),
                  icon: Icon(voice ? IconsaxPlusLinear.volume_high : IconsaxPlusLinear.volume_slash),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          EnamelButton(
            id: 'arrived',
            label: 'Je suis arrivé',
            tone: near || guide.arrived.value ? Tone.leaf : Tone.plain,
            height: 60,
            busy: _arriving,
            onPressed: _arrive,
          ),
        ],
      ),
    );
  }
}
