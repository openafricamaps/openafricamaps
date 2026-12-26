import 'dart:async';

import 'package:get/get.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/data/repositories/maps_repository.dart';
import 'package:openafricamaps_mobile/data/services/location_service.dart';
import 'package:openafricamaps_mobile/data/services/screen_service.dart';
import 'package:openafricamaps_mobile/data/services/voice_service.dart';
import 'package:openafricamaps_mobile/features/navigation/models/trip.dart';
import 'package:openafricamaps_mobile/features/settings/controllers/settings_controller.dart';
import 'package:openafricamaps_mobile/utils/device/haptics.dart';

/// Suit un trajet : donne les positions à la session du SDK et montre ce qu'elle répond.
class NavigationController extends GetxController {
  /// [simulatedStart] : heure de départ d'une simulation, pour les tests.
  NavigationController(
    this._maps,
    this._location,
    this._voice,
    this._screen,
    this.trip, {
    DateTime? simulatedStart,
  }) : _simulatedClock = simulatedStart ?? DateTime.now();

  /// La simulation roule à 40 km/h, avec une horloge 4 fois plus rapide.
  static const double _simulatedSpeed = 40 / 3.6;
  static const int _simulatedRush = 4;
  static const Duration _tick = Duration(milliseconds: 500);

  final MapsRepository _maps;
  final LocationService _location;
  final VoiceService _voice;
  final ScreenService _screen;
  final Trip trip;

  OamClient get client => _maps.client;

  late final NavigationSession session = NavigationSession(
    client,
    destination: trip.destination,
    options: NavigationOptions(mode: trip.mode, lang: MapsRepository.lang),
    now: () => trip.simulated ? _simulatedClock : DateTime.now(),
  );

  late final Rx<NavigationState> state = session.state.obs;
  final Rxn<OamRoute> route = Rxn<OamRoute>();
  final RxnString error = RxnString();
  final RxBool following = true.obs;
  final RxBool voice = SettingsController.instance.voiceEnabled.value.obs;

  DateTime _simulatedClock;
  StreamSubscription<NavigationEvent>? _events;
  StreamSubscription<Fix>? _fixes;
  Timer? _drive;
  OamMapController? _map;
  double? _heading;

  bool get arrived => state.value.status == NavigationStatus.arrived;

  @override
  void onReady() {
    super.onReady();
    _events = session.events.listen(_onEvent);
    begin();
  }

  @override
  void onClose() {
    _drive?.cancel();
    _fixes?.cancel();
    _events?.cancel();
    session.dispose();
    _voice.stop();
    _screen.stayOn(false);
    super.onClose();
  }

  Future<void> begin() async {
    error.value = null;
    try {
      final from = trip.simulated ? trip.origin : (await _location.current()).point;
      if (isClosed) return;
      await session.start(from);
      if (isClosed) return;
      _show(session.route);
      _screen.stayOn(true);
      trip.simulated ? _simulate() : _followPhone();
    } on LocationFailure catch (failure) {
      if (!isClosed) error.value = failure.message;
    } on Exception catch (failure) {
      if (!isClosed) error.value = MapsRepository.explain(failure);
    }
  }

  void onMapReady(OamMapController map) {
    _map = map;
    _follow();
  }

  void onUserMove() => following.value = false;

  void recenter() {
    following.value = true;
    _follow();
  }

  void toggleVoice() {
    voice.toggle();
    if (!voice.value) _voice.stop();
  }

  void _onEvent(NavigationEvent event) {
    if (isClosed) return;
    state.value = session.state;
    switch (event) {
      case AnnouncementEvent(:final text?) when voice.value:
        _voice.say(text);
      case ReroutedEvent(:final route):
        _show(route);
      case ArrivalEvent():
        _drive?.cancel();
        _fixes?.cancel();
        _screen.stayOn(false);
        Haptics.success();
      default:
    }
  }

  void _show(OamRoute? next) {
    route.value = next;
    state.value = session.state;
    if (next != null && next.points.length > 1) _heading ??= RouteDrive(next.points).at(0).heading;
    _follow();
  }

  void _followPhone() {
    _fixes = _location.follow().listen(
      _move,
      onError: (Object failure) =>
          error.value = failure is LocationFailure ? failure.message : MapsRepository.explain(failure),
    );
  }

  void _simulate() {
    final points = session.route?.points;
    if (points == null || points.length < 2) return;
    final drive = RouteDrive(points);
    final step = _tick * _simulatedRush;
    var meters = 0.0;
    _drive = Timer.periodic(_tick, (_) {
      _simulatedClock = _simulatedClock.add(step);
      meters += _simulatedSpeed * step.inMilliseconds / 1000;
      final (:point, :heading) = drive.at(meters);
      _move((point: point, heading: heading, speed: _simulatedSpeed));
    });
  }

  void _move(Fix fix) {
    _heading = fix.heading ?? _heading;
    state.value = session.updatePosition(fix.point, heading: fix.heading, speed: fix.speed);
    _follow();
  }

  void _follow() {
    if (!following.value) return;
    final now = state.value;
    _map?.moveTo(
      now.snappedPosition ?? now.position ?? trip.origin,
      zoom: 17,
      bearing: _heading ?? 0,
      tilt: 45,
      duration: _tick,
    );
  }
}
