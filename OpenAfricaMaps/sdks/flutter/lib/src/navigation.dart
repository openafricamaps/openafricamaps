import 'dart:async';
import 'dart:math';

import 'client.dart';
import 'geometry.dart';
import 'models.dart';
import 'route_line.dart';

export 'route_line.dart' show AnnouncementStage;

// Same engine as `NavigationSession` in the TypeScript SDK: a change here goes
// there too. `test/navigation_parity_test.dart` replays the same drives in both.

enum NavigationStatus { idle, starting, navigating, arrived, stopped }

enum NavigationErrorCode {
  /// `start()` was called while a trip is already running.
  alreadyStarted,

  /// A coordinate is unusable.
  invalidPosition,

  /// A fix implied an impossible speed and was ignored.
  gpsJump,

  /// The API answered without a usable route.
  invalidRoute,

  /// The reroute request failed; the previous route is kept. See `cause`.
  rerouteFailed,
}

class NavigationException implements Exception {
  const NavigationException(this.code, this.message, [this.cause]);

  final NavigationErrorCode code;
  final String message;
  final Object? cause;

  @override
  String toString() => 'NavigationException(${code.name}): $message';
}

class NavigationOptions {
  const NavigationOptions({
    this.mode,
    this.lang,
    this.avoid = const [],
    this.autoReroute = true,
    this.offRouteThresholdMeters = 45,
    this.offRouteWindow = const Duration(seconds: 5),
    this.rerouteCooldown = const Duration(seconds: 10),
    this.rerouteTimeout = const Duration(seconds: 20),
    this.arrivalRadiusMeters = 25,
    this.farMeters = 200,
    this.nearMeters = 50,
    this.nowMeters = 15,
    this.maxSpeedMps = 60,
  });

  final TransportMode? mode;
  final String? lang;
  final List<AvoidFeature> avoid;

  /// Request a new route automatically once off route.
  final bool autoReroute;

  /// Distance to the route beyond which a fix counts as off route.
  final double offRouteThresholdMeters;

  /// How long the vehicle must stay off route before it is reported.
  final Duration offRouteWindow;

  /// Minimum delay between two automatic reroutes, also after a failure.
  final Duration rerouteCooldown;

  /// After this delay an unanswered reroute no longer blocks the next one.
  final Duration rerouteTimeout;

  /// Distance at which a stop counts as reached.
  final double arrivalRadiusMeters;

  /// Distances of the three announcements of a manoeuvre.
  final double farMeters;
  final double nearMeters;
  final double nowMeters;

  /// Fixes implying a higher speed are treated as GPS jumps.
  final double maxSpeedMps;
}

class NavigationStop {
  const NavigationStop({
    required this.index,
    required this.isDestination,
    required this.location,
    required this.distanceMeters,
    required this.durationSeconds,
  });

  /// Index in the waypoints; their number for the destination.
  final int index;
  final bool isDestination;
  final GeoPoint location;
  final double distanceMeters;
  final double durationSeconds;
}

class NavigationState {
  const NavigationState({
    required this.status,
    this.position,
    this.snappedPosition,
    this.distanceFromRouteMeters,
    this.isOffRoute = false,
    this.isRerouting = false,
    this.remainingDistanceMeters = 0,
    this.remainingDurationSeconds = 0,
    this.arrivalTime,
    this.nextStop,
    this.nextManeuver,
    this.distanceToNextManeuverMeters,
  });

  final NavigationStatus status;

  /// Last accepted GPS position.
  final GeoPoint? position;

  /// Position projected on the route; stays at the last known point when off route.
  final GeoPoint? snappedPosition;
  final double? distanceFromRouteMeters;
  final bool isOffRoute;
  final bool isRerouting;

  /// To the final destination, remaining waypoints included.
  final double remainingDistanceMeters;
  final double remainingDurationSeconds;
  final DateTime? arrivalTime;
  final NavigationStop? nextStop;
  final RouteManeuver? nextManeuver;
  final double? distanceToNextManeuverMeters;
}

sealed class NavigationEvent {
  const NavigationEvent();
}

/// After every accepted fix and every route change.
class ProgressEvent extends NavigationEvent {
  const ProgressEvent(this.state);

  final NavigationState state;
}

/// Something to say to the driver.
class AnnouncementEvent extends NavigationEvent {
  const AnnouncementEvent(
    this.stage,
    this.maneuver,
    this.distanceMeters,
    this.text,
  );

  final AnnouncementStage stage;
  final RouteManeuver maneuver;

  /// Real distance left to the manoeuvre.
  final int distanceMeters;

  /// What to say, without any distance. Null when the sentence of the API would
  /// be wrong at this distance: before the arrival ("you have arrived"), or when
  /// the route has no instruction text.
  final String? text;
}

/// The next manoeuvre changed.
class ManeuverEvent extends NavigationEvent {
  const ManeuverEvent(this.maneuver, this.distanceMeters);

  final RouteManeuver? maneuver;
  final int? distanceMeters;
}

/// Once per departure from the route.
class OffRouteEvent extends NavigationEvent {
  const OffRouteEvent(this.state);

  final NavigationState state;
}

class ReroutingEvent extends NavigationEvent {
  const ReroutingEvent(this.state);

  final NavigationState state;
}

class ReroutedEvent extends NavigationEvent {
  const ReroutedEvent(this.route, this.state);

  final OamRoute route;
  final NavigationState state;
}

class WaypointEvent extends NavigationEvent {
  const WaypointEvent(this.index, this.location);

  final int index;
  final GeoPoint location;
}

class ArrivalEvent extends NavigationEvent {
  const ArrivalEvent(this.state);

  final NavigationState state;
}

class ProblemEvent extends NavigationEvent {
  const ProblemEvent(this.error);

  final NavigationException error;
}

/// Asks for a route between two consecutive stops.
typedef RouteLoader = Future<OamRoute?> Function(GeoPoint from, GeoPoint to);

/// Slack around a fix-to-fix move before it is called a jump.
const _jumpMarginMeters = 50;

/// Consistent "impossible" fixes after which the new place is believed.
const _jumpConfirmations = 3;

/// Consistent matches needed to pick up the route again after losing it.
const _rejoinConfirmations = 3;
const _searchMarginMeters = 60.0;
const _backtrackMeters = 50;

/// Weight of an along-route mismatch against a lateral one.
const _alongWeight = 0.25;
const _maxHeadingPenaltyMeters = 40;
const _headingToleranceDegrees = 60;

/// Below this speed the GPS heading is noise.
const _minHeadingSpeedMps = 1.5;
const _minCourseMeters = 10;

/// A manoeuvre passed between two fixes is still announced within this distance.
const _lateAnnouncementMeters = 30;

/// Going back this far before a manoeuvre makes it the next one again.
const _maneuverRetreatMeters = 40;
const _stationarySpeedMps = 0.5;

/// Inertia of the pace: the first minutes must not swing the arrival time.
const _pacePriorSeconds = 120;
const _paceMemorySeconds = 600;

/// Follows a vehicle along its route, announces the turns and asks for a new
/// route when the vehicle leaves it.
///
/// ```dart
/// final session = NavigationSession(oam, destination: const GeoPoint(12.65, -7.98));
/// session.events.listen((event) {
///   if (event case AnnouncementEvent(:final text?)) speak(text);
/// });
/// await session.start(const GeoPoint(12.6392, -8.0028));
/// session.updatePosition(position, heading: heading, speed: speed);
/// ```
///
/// It has no timer: everything happens inside [updatePosition] or when a route
/// request settles.
class NavigationSession {
  NavigationSession(
    OamClient client, {
    required GeoPoint destination,
    List<GeoPoint> waypoints = const [],
    NavigationOptions options = const NavigationOptions(),
    DateTime Function() now = DateTime.now,
  }) : this.withLoader(
         (from, to) async {
           final response = await client.navigation(
             from: from,
             to: to,
             mode: options.mode,
             lang: options.lang,
             avoid: options.avoid,
           );
           return response.data.routes.firstOrNull;
         },
         destination: destination,
         waypoints: waypoints,
         options: options,
         now: now,
       );

  /// For routes that do not come straight from an [OamClient].
  NavigationSession.withLoader(
    this._load, {
    required GeoPoint destination,
    List<GeoPoint> waypoints = const [],
    this.options = const NavigationOptions(),
    DateTime Function() now = DateTime.now,
  }) : _stops = [...waypoints, destination],
       _clock = now {
    _stops.forEach(_requireValid);
  }

  final RouteLoader _load;
  final NavigationOptions options;
  final List<GeoPoint> _stops;
  final DateTime Function() _clock;
  final _controller = StreamController<(int, NavigationEvent)>.broadcast();

  NavigationStatus _status = NavigationStatus.idle;

  /// Changes on start and stop: anything started under another epoch is void.
  int _epoch = 0;
  List<NavigationEvent Function()> _outbox = [];

  List<RouteLine> _legs = [];
  int _legIndex = 0;
  int _stepIndex = 0;
  double _along = 0;
  double _maxAlong = 0;
  double? _lateral;

  _Fix? _lastFix;
  _Fix? _suspectFix;
  int _suspectCount = 0;

  /// Distance and start time of the movement since the last fix matched to the route.
  double _travelled = 0;
  int _matchedAt = 0;
  int _missCount = 0;
  ({double along, int count})? _candidate;

  /// False until the vehicle first reaches the route (it may start in a courtyard).
  bool _joined = true;
  double _joinOffset = 0;

  bool _offRoute = false;
  int? _offSince;
  int _offCount = 0;

  int _lastRequestId = 0;

  /// Answers to requests up to this one are ignored.
  int _settledRequestId = 0;
  final Map<int, int> _pending = {};
  int? _lastAttemptAt;

  double _movingSeconds = 0;
  double _plannedSeconds = 0;

  /// What happens during the trip. Listen before [start]: the first events come
  /// as soon as the route is ready. Nothing comes after [stop].
  Stream<NavigationEvent> get events => _controller.stream
      .where((entry) => entry.$1 == _epoch)
      .map((entry) => entry.$2);

  NavigationState get state => _snapshot();

  /// Route being followed, up to the next stop.
  OamRoute? get route => _legs.elementAtOrNull(_legIndex)?.route;

  /// Routes still to drive, the current one first.
  List<OamRoute> get routes => [
    for (final leg in _legs.skip(_legIndex)) leg.route,
  ];

  /// Fetches the routes and starts guidance.
  ///
  /// Pass [routes] (one per leg, from `client.navigation()`) to reuse routes the
  /// user has already seen. Throws when the request fails; the session is then
  /// idle again and [start] can be retried.
  Future<NavigationState> start(
    GeoPoint origin, {
    List<OamRoute>? routes,
  }) async {
    if (_status == NavigationStatus.starting ||
        _status == NavigationStatus.navigating) {
      throw const NavigationException(
        NavigationErrorCode.alreadyStarted,
        'This navigation session is already running.',
      );
    }
    _requireValid(origin);
    if (routes != null && routes.length != _stops.length) {
      throw NavigationException(
        NavigationErrorCode.invalidRoute,
        'Expected ${_stops.length} route(s), one per leg, got ${routes.length}.',
      );
    }

    _reset();
    final epoch = ++_epoch;
    _status = NavigationStatus.starting;
    final originFix = _Fix(origin, null, null, _now());
    _lastFix = originFix;

    final List<RouteLine> legs;
    try {
      legs = routes != null
          ? routes.map(_measure).toList()
          : await Future.wait([
              for (final (i, stop) in _stops.indexed)
                _fetchLeg(i == 0 ? origin : _stops[i - 1], stop),
            ]);
    } catch (_) {
      if (epoch != _epoch) return _snapshot();
      _status = NavigationStatus.idle;
      rethrow;
    }
    if (epoch != _epoch) return _snapshot();

    _legs = legs;
    _status = NavigationStatus.navigating;
    _enterLeg(originFix);
    _advance(_lastFix!);
    _flush();
    return _snapshot();
  }

  /// Ends guidance. Pending route answers are ignored.
  void stop() {
    _epoch++;
    _outbox = [];
    _cancelRequests();
    if (_status != NavigationStatus.arrived) _status = NavigationStatus.stopped;
  }

  /// Stops and releases the session, which cannot be used afterwards.
  void dispose() {
    stop();
    unawaited(_controller.close());
  }

  /// Feeds one GPS fix. [heading] is in degrees clockwise from north and [speed]
  /// in m/s, as `geolocator` gives them; both may be missing or negative.
  ///
  /// Never throws on bad input: an unusable fix is reported by a [ProblemEvent]
  /// and ignored. Does nothing unless a trip is running.
  NavigationState updatePosition(
    GeoPoint position, {
    double? heading,
    double? speed,
  }) {
    if (_status != NavigationStatus.starting &&
        _status != NavigationStatus.navigating) {
      return _snapshot();
    }
    if (!position.isValid) {
      _report(
        NavigationException(
          NavigationErrorCode.invalidPosition,
          'Ignored an invalid position ($position).',
        ),
      );
      _flush();
      return _snapshot();
    }

    final usableHeading = _usable(heading);
    final fix = _Fix(
      position,
      usableHeading == null ? null : usableHeading % 360,
      _usable(speed),
      _now(),
    );
    if (_status == NavigationStatus.starting) {
      // The route is still loading: remember where the vehicle is by then.
      _lastFix = fix;
      return _snapshot();
    }

    final verdict = _screen(fix);
    if (verdict == _Verdict.jump) {
      _report(
        const NavigationException(
          NavigationErrorCode.gpsJump,
          'Ignored an impossible GPS jump.',
        ),
      );
    } else {
      final previous = _lastFix;
      _lastFix = fix;
      if (previous != null) {
        _travelled += distanceMeters(previous.point, fix.point);
      }
      // After a real relocation nothing links the vehicle to its old progress.
      if (verdict == _Verdict.relocated) _missCount = _rejoinConfirmations;
      _advance(fix, previous);
    }
    _flush();
    return _snapshot();
  }

  /// Requests a new route now, ignoring the cooldown. Completes once the answer
  /// has been applied, ignored or reported; never fails because of the network.
  Future<void> reroute() async {
    if (_status != NavigationStatus.navigating) return;
    final request = _requestReroute();
    _flush();
    await request;
  }

  /// Gives up the next waypoint and heads for the following stop.
  NavigationState skipWaypoint() {
    final fix = _lastFix;
    if (_status == NavigationStatus.navigating &&
        fix != null &&
        _legIndex < _legs.length - 1) {
      _cancelRequests();
      _legIndex++;
      _enterLeg(fix);
      // The next leg starts at the skipped stop: being away from it must
      // trigger a reroute, unlike a trip starting beside the road.
      _joined = true;
      _missCount = _rejoinConfirmations;
      _lastAttemptAt = null;
      _outbox.add(() => ProgressEvent(_snapshot()));
      _flush();
    }
    return _snapshot();
  }

  // ── Position tracking ─────────────────────────────────────────────────────

  /// Rejects teleports, unless several fixes in a row agree on the new place.
  _Verdict _screen(_Fix fix) {
    final last = _lastFix;
    if (last == null || _isReachable(last, fix)) {
      _suspectFix = null;
      _suspectCount = 0;
      return _Verdict.ok;
    }
    final suspect = _suspectFix;
    _suspectCount = suspect != null && _isReachable(suspect, fix)
        ? _suspectCount + 1
        : 1;
    _suspectFix = fix;
    if (_suspectCount < _jumpConfirmations) return _Verdict.jump;
    _suspectFix = null;
    _suspectCount = 0;
    return _Verdict.relocated;
  }

  bool _isReachable(_Fix from, _Fix to) {
    final seconds = max(0, to.at - from.at) / 1000;
    return distanceMeters(from.point, to.point) <=
        _jumpMarginMeters + options.maxSpeedMps * seconds;
  }

  /// One accepted fix: match, off-route check, stops, announcements, reroute.
  void _advance(_Fix fix, [_Fix? previous]) {
    final course = _courseOf(fix, previous);
    final before = _along;
    final leg = _legIndex;
    final wasFollowing = _missCount == 0;
    final matched = _matchPosition(fix, course, previous);

    if (matched && wasFollowing && leg == _legIndex && previous != null) {
      _learnPace(fix, previous, before);
    }
    _trackOffRoute(fix, matched);
    _checkStops(fix, matched);

    if (_status == NavigationStatus.navigating) {
      if (matched && !_offRoute) _announce();
      if (_offRoute && options.autoReroute && _canReroute(fix.at)) {
        unawaited(_requestReroute());
      }
    }
    _outbox.add(() => ProgressEvent(_snapshot()));
  }

  /// Projects the fix on the route.
  ///
  /// The search is limited to what the vehicle can have driven since its last
  /// matched position. That is what keeps the projection from jumping to a later
  /// pass when the route crosses itself or comes back along the same street.
  bool _matchPosition(_Fix fix, double? course, _Fix? previous) {
    final leg = _legs[_legIndex];
    final reach =
        min(
          _travelled * 3,
          options.maxSpeedMps * max(0, fix.at - _matchedAt) / 1000,
        ) +
        _searchMarginMeters;
    final expected = _along + _travelled;
    final local = _match(
      leg,
      fix,
      course,
      _along - _backtrackMeters - _travelled * 1.5,
      _along + reach,
      expected,
    );
    _lateral = local.lateral;

    if (_missCount < 2) {
      if (local.lateral <= options.offRouteThresholdMeters) {
        _accept(local, fix);
        return true;
      }
      if (_matchNextLeg(leg, fix, course, reach, expected)) return true;
    }

    // Lost for several fixes: any part of the route may be next, but a single
    // fix is not proof, the vehicle may only be crossing it.
    final anywhere = _match(leg, fix, course, 0, leg.total, expected);
    final plausible =
        anywhere.lateral <= options.offRouteThresholdMeters &&
        leg.headingGap(anywhere.along, course) <= _headingToleranceDegrees;
    if (plausible) {
      final step = previous == null
          ? 0.0
          : distanceMeters(previous.point, fix.point);
      final candidate = _candidate;
      final consistent =
          candidate != null &&
          (anywhere.along - candidate.along).abs() <= step * 1.5 + 30;
      final count = consistent ? candidate.count + 1 : 1;
      _candidate = (along: anywhere.along, count: count);
      if (count >= _rejoinConfirmations) {
        _accept(anywhere, fix);
        _maxAlong = anywhere.along;
        return true;
      }
    } else {
      _candidate = null;
    }
    _missCount++;
    return false;
  }

  /// A stop passed between two distant fixes: the vehicle is already on the next leg.
  bool _matchNextLeg(
    RouteLine leg,
    _Fix fix,
    double? course,
    double reach,
    double expected,
  ) {
    final next = _legs.elementAtOrNull(_legIndex + 1);
    final rest = leg.total - _along;
    if (next == null || rest > reach) return false;
    final match = _match(
      next,
      fix,
      course,
      0,
      reach - rest,
      expected - leg.total,
    );
    if (match.lateral > options.offRouteThresholdMeters) return false;
    _completeStop(fix);
    _accept(match, fix);
    return true;
  }

  Match _match(
    RouteLine leg,
    _Fix fix,
    double? course,
    double from,
    double to,
    double expected,
  ) {
    Match? best;
    var bestScore = double.infinity;
    Match? nearest;
    for (var i = 0; i < leg.points.length - 1; i++) {
      if (leg.cumulative[i + 1] < from || leg.cumulative[i] > to) continue;
      final match = leg.project(i, fix.point, from, to);
      if (nearest == null || match.lateral < nearest.lateral) nearest = match;
      if (match.lateral > options.offRouteThresholdMeters) continue;
      final gap = course == null
          ? 0.0
          : angleBetween(
              course,
              bearingDegrees(leg.points[i], leg.points[i + 1]),
            );
      final excess = max(0, gap - _headingToleranceDegrees);
      final score =
          match.lateral +
          _alongWeight * (match.along - expected).abs() +
          _maxHeadingPenaltyMeters * excess / (180 - _headingToleranceDegrees);
      if (score < bestScore) {
        bestScore = score;
        best = match;
      }
    }
    return best ??
        nearest ??
        Match(_along, distanceMeters(leg.points.first, fix.point));
  }

  void _accept(Match match, _Fix fix) {
    _along = match.along;
    _maxAlong = max(_maxAlong, match.along);
    _lateral = match.lateral;
    _travelled = 0;
    _matchedAt = fix.at;
    _missCount = 0;
    _candidate = null;
    _joined = true;
  }

  /// Off route = too far from the line, or clearly driving back along it, for long enough.
  void _trackOffRoute(_Fix fix, bool matched) {
    final bool isOff;
    if (matched) {
      isOff = _maxAlong - _along > 2 * options.offRouteThresholdMeters;
    } else {
      final lateral = _lateral ?? 0;
      if (!_joined) _joinOffset = min(_joinOffset, lateral);
      isOff =
          lateral >
          options.offRouteThresholdMeters + (_joined ? 0 : _joinOffset);
      // Close to the line but not confirmed yet: no verdict either way.
      if (!isOff && _offRoute) return;
    }

    if (!isOff) {
      // Back on the planned route: a reroute still in flight is now useless.
      if (_offRoute) _cancelRequests();
      _offRoute = false;
      _offSince = null;
      _offCount = 0;
      return;
    }
    final since = _offSince ??= fix.at;
    _offCount++;
    if (!_offRoute &&
        _offCount >= 2 &&
        fix.at - since >= options.offRouteWindow.inMilliseconds) {
      _offRoute = true;
      _outbox.add(() => OffRouteEvent(_snapshot()));
    }
  }

  void _learnPace(_Fix fix, _Fix previous, double before) {
    final seconds = max(0, fix.at - previous.at) / 1000;
    if (seconds == 0) return;
    final speed =
        fix.speed ?? distanceMeters(previous.point, fix.point) / seconds;
    // A delivery stop says nothing about how fast the vehicle drives.
    if (speed < _stationarySpeedMps) return;
    final leg = _legs[_legIndex];
    final decay = exp(-seconds / _paceMemorySeconds);
    _movingSeconds = _movingSeconds * decay + seconds;
    _plannedSeconds = max(
      0,
      _plannedSeconds * decay + leg.secondsAt(_along) - leg.secondsAt(before),
    );
  }

  /// Actual over planned driving time: above 1 when slower than the API expected.
  double _pace() {
    final ratio =
        (_movingSeconds + _pacePriorSeconds) /
        (_plannedSeconds + _pacePriorSeconds);
    return min(2, max(0.5, ratio));
  }

  // ── Stops ─────────────────────────────────────────────────────────────────

  void _checkStops(_Fix fix, bool matched) {
    final radius = options.arrivalRadiusMeters;
    var onRoute = matched;
    while (_status == NavigationStatus.navigating) {
      final remaining = _legs[_legIndex].total - _along;
      final direct = distanceMeters(fix.point, _stops[_legIndex]);
      // Passing close to the stop on another carriageway, with a long way left
      // on the route, is not an arrival.
      final reached =
          (onRoute && remaining <= radius) ||
          (direct <= radius && (!onRoute || remaining <= 4 * radius));
      if (!reached) return;
      _completeStop(fix);
      if (_status != NavigationStatus.navigating) return;
      final first = _match(
        _legs[_legIndex],
        fix,
        null,
        0,
        _searchMarginMeters,
        0,
      );
      onRoute = first.lateral <= options.offRouteThresholdMeters;
      if (onRoute) _accept(first, fix);
    }
  }

  /// Marks the current stop as reached, then moves to the next leg or ends the trip.
  void _completeStop(_Fix fix) {
    final leg = _legs[_legIndex];
    final arrive = leg.steps.lastOrNull;
    if (arrive != null &&
        arrive.maneuver.type == ManeuverType.arrive &&
        !arrive.fired.contains(AnnouncementStage.now)) {
      _queueAnnouncement(arrive, AnnouncementStage.now, 0);
    }
    _cancelRequests();
    _offRoute = false;

    if (_legIndex == _legs.length - 1) {
      _along = leg.total;
      _stepIndex = leg.steps.length;
      _status = NavigationStatus.arrived;
      _outbox.add(() => ArrivalEvent(_snapshot()));
      return;
    }
    final index = _legIndex;
    _outbox.add(() => WaypointEvent(index, _stops[index]));
    _legIndex++;
    _enterLeg(fix);
  }

  /// Resets the progress on the current leg, for a vehicle located at [fix].
  void _enterLeg(_Fix fix) {
    final start = _match(
      _legs[_legIndex],
      fix,
      null,
      0,
      _searchMarginMeters,
      0,
    );
    final last = _lastFix;
    _along = 0;
    _maxAlong = 0;
    _stepIndex = 0;
    _lateral = start.lateral;
    _joined = start.lateral <= options.offRouteThresholdMeters;
    _joinOffset = start.lateral;
    _travelled = last == null ? 0 : distanceMeters(fix.point, last.point);
    _matchedAt = fix.at;
    _missCount = 0;
    _candidate = null;
    _offRoute = false;
    _offSince = null;
    _offCount = 0;
  }

  // ── Manoeuvres and announcements ──────────────────────────────────────────

  void _announce() {
    final steps = _legs[_legIndex].steps;
    final previousIndex = _stepIndex;
    var index = _stepIndex;
    while (index > 0 &&
        steps[index - 1].along - _along > _maneuverRetreatMeters) {
      index--;
    }
    Step? missed;
    while (index < steps.length &&
        steps[index].maneuver.type != ManeuverType.arrive &&
        steps[index].along <= _along) {
      final step = steps[index];
      final isRecent = _along - step.along <= _lateAnnouncementMeters;
      missed = isRecent && !step.fired.contains(AnnouncementStage.now)
          ? step
          : null;
      index++;
    }
    _stepIndex = index;

    final next = steps.elementAtOrNull(index);
    final left = next == null ? 0.0 : next.along - _along;
    if (index != previousIndex) {
      _outbox.add(
        () => ManeuverEvent(next?.maneuver, next == null ? null : left.round()),
      );
    }

    final stage = next == null ? null : _stageAt(next, left);
    // Two manoeuvres at once: only the one still ahead is worth saying.
    if (missed != null && stage != AnnouncementStage.now) {
      _queueAnnouncement(missed, AnnouncementStage.now, 0);
    }
    if (next != null && stage != null && !next.fired.contains(stage)) {
      _queueAnnouncement(next, stage, left);
    }
  }

  AnnouncementStage? _stageAt(Step step, double left) {
    // The arrival itself is announced when the stop is reached.
    if (left <= options.nowMeters &&
        step.maneuver.type != ManeuverType.arrive) {
      return AnnouncementStage.now;
    }
    if (left <= options.nearMeters) return AnnouncementStage.near;
    return left <= options.farMeters ? AnnouncementStage.far : null;
  }

  void _queueAnnouncement(Step step, AnnouncementStage stage, double left) {
    // Reaching a stage makes the earlier ones obsolete.
    step.fired.addAll(AnnouncementStage.values.take(stage.index + 1));
    final maneuver = step.maneuver;
    final premature =
        maneuver.type == ManeuverType.arrive && stage != AnnouncementStage.now;
    _outbox.add(
      () => AnnouncementEvent(
        stage,
        maneuver,
        max(0, left.round()),
        premature ? null : maneuver.voiceInstruction,
      ),
    );
  }

  // ── Rerouting ─────────────────────────────────────────────────────────────

  bool _canReroute(int at) {
    final last = _lastAttemptAt;
    if (last != null && at - last < options.rerouteCooldown.inMilliseconds) {
      return false;
    }
    // One request at a time, but a lost one must not block the trip.
    return _pending.values.every(
      (sentAt) => at - sentAt >= options.rerouteTimeout.inMilliseconds,
    );
  }

  Future<void> _requestReroute() async {
    final from = _lastFix;
    if (from == null) return;
    final epoch = _epoch;
    final id = ++_lastRequestId;
    _pending[id] = _now();
    _lastAttemptAt = _now();
    _outbox.add(() => ReroutingEvent(_snapshot()));

    RouteLine? leg;
    Object? failure;
    try {
      leg = await _fetchLeg(from.point, _stops[_legIndex]);
    } catch (error) {
      failure = error;
    }

    // Stopped, back on route, stop reached, or a newer answer already applied.
    if (epoch != _epoch || id <= _settledRequestId) return;
    _pending.remove(id);
    _lastAttemptAt = _now();

    if (leg == null) {
      _report(
        NavigationException(
          NavigationErrorCode.rerouteFailed,
          'Rerouting failed; the previous route is kept.',
          failure,
        ),
      );
    } else {
      _applyReroute(leg, id, from);
    }
    _flush();
  }

  void _applyReroute(RouteLine leg, int id, _Fix from) {
    _settledRequestId = id;
    _pending.removeWhere((other, _) => other < id);
    // "Head out on…" makes no sense while already driving.
    final first = leg.steps.firstOrNull;
    if (first?.maneuver.type == ManeuverType.depart) {
      first!.fired.addAll(AnnouncementStage.values);
    }
    _legs[_legIndex] = leg;
    _enterLeg(from);
    _outbox.add(() => ReroutedEvent(leg.route, _snapshot()));
    // The vehicle kept moving while the request was in flight.
    _advance(_lastFix!, from);
    // Following the new route: a newer answer would only replace it for nothing.
    if (_missCount == 0) _cancelRequests();
  }

  void _cancelRequests() {
    _settledRequestId = _lastRequestId;
    _pending.clear();
  }

  Future<RouteLine> _fetchLeg(GeoPoint from, GeoPoint to) async {
    final route = await _load(from, to);
    if (route == null) {
      throw const NavigationException(
        NavigationErrorCode.invalidRoute,
        'The API returned no route.',
      );
    }
    return _measure(route);
  }

  // ── State and events ──────────────────────────────────────────────────────

  int _now() => _clock().millisecondsSinceEpoch;

  void _reset() {
    _cancelRequests();
    _legs = [];
    _legIndex = 0;
    _stepIndex = 0;
    _along = 0;
    _maxAlong = 0;
    _lateral = null;
    _suspectFix = null;
    _suspectCount = 0;
    _offRoute = false;
    _lastAttemptAt = null;
    _movingSeconds = 0;
    _plannedSeconds = 0;
  }

  NavigationState _snapshot() {
    final position = _lastFix?.point;
    final leg = _legs.elementAtOrNull(_legIndex);
    if (leg == null) {
      return NavigationState(status: _status, position: position);
    }

    final pace = _pace();
    final stopMeters = leg.total - _along;
    final stopSeconds =
        (leg.secondsAt(leg.total) - leg.secondsAt(_along)) * pace;
    var meters = stopMeters;
    var seconds = stopSeconds;
    for (final later in _legs.skip(_legIndex + 1)) {
      meters += later.total;
      seconds += later.secondsAt(later.total) * pace;
    }
    final arrived = _status == NavigationStatus.arrived;
    final step = arrived ? null : leg.steps.elementAtOrNull(_stepIndex);
    return NavigationState(
      status: _status,
      position: position,
      snappedPosition: leg.pointAt(_along),
      distanceFromRouteMeters: _lateral,
      isOffRoute: _offRoute,
      isRerouting: _pending.isNotEmpty,
      remainingDistanceMeters: meters,
      remainingDurationSeconds: seconds,
      arrivalTime: DateTime.fromMillisecondsSinceEpoch(
        _now() + (seconds * 1000).round(),
      ),
      nextStop: arrived
          ? null
          : NavigationStop(
              index: _legIndex,
              isDestination: _legIndex == _legs.length - 1,
              location: _stops[_legIndex],
              distanceMeters: stopMeters,
              durationSeconds: stopSeconds,
            ),
      nextManeuver: step?.maneuver,
      distanceToNextManeuverMeters: step == null
          ? null
          : max(0, step.along - _along),
    );
  }

  void _report(NavigationException error) =>
      _outbox.add(() => ProblemEvent(error));

  /// Sends the queued events once the session is consistent again, so that a
  /// listener can safely call back into it.
  void _flush() {
    final events = _outbox;
    _outbox = [];
    if (_controller.isClosed) return;
    for (final build in events) {
      _controller.add((_epoch, build()));
    }
  }
}

enum _Verdict { ok, jump, relocated }

class _Fix {
  const _Fix(this.point, this.heading, this.speed, this.at);

  final GeoPoint point;
  final double? heading;
  final double? speed;

  /// Epoch milliseconds.
  final int at;
}

/// Direction of travel: the GPS heading when it is reliable, else the last move.
double? _courseOf(_Fix fix, _Fix? previous) {
  final speed = fix.speed;
  if (fix.heading != null && (speed == null || speed >= _minHeadingSpeedMps)) {
    return fix.heading;
  }
  if (previous != null &&
      distanceMeters(previous.point, fix.point) >= _minCourseMeters) {
    return bearingDegrees(previous.point, fix.point);
  }
  return null;
}

/// Some devices send -1 for "unknown".
double? _usable(double? value) =>
    value != null && value.isFinite && value >= 0 ? value : null;

void _requireValid(GeoPoint point) {
  if (!point.isValid) {
    throw NavigationException(
      NavigationErrorCode.invalidPosition,
      'Invalid coordinate: $point.',
    );
  }
}

RouteLine _measure(OamRoute route) =>
    RouteLine.measure(route) ??
    (throw const NavigationException(
      NavigationErrorCode.invalidRoute,
      'The route cannot be followed: pass one route per leg, with a valid line.',
    ));
