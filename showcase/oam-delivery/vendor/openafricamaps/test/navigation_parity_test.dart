import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:openafricamaps/openafricamaps.dart';

/// Replays the drives of the TypeScript engine, recorded by
/// `tool/record-navigation.mjs`: same positions, same answers, same events.
void main() {
  final recording =
      jsonDecode(File('test/fixtures/navigation_drives.json').readAsStringSync())
          as Map<String, dynamic>;
  final routes = (recording['routes'] as List<dynamic>).cast<Map<String, dynamic>>();
  final drives = (recording['drives'] as List<dynamic>).cast<Map<String, dynamic>>();

  test('the recording is complete', () => expect(drives.length, greaterThan(30)));

  for (final (number, drive) in drives.indexed) {
    test('${number + 1}. ${drive['name']}', () => _replay(drive, routes));
  }
}

Future<void> _replay(Map<String, dynamic> drive, List<Map<String, dynamic>> routes) async {
  final log = (drive['log'] as List<dynamic>).cast<Map<String, dynamic>>();
  final options = drive['options'] as Map<String, dynamic>;
  final requests = <Completer<OamRoute?>>[];
  var clock = 0;

  final session = NavigationSession.withLoader(
    (from, to) => (requests..add(Completer())).last.future,
    destination: _point(options['destination']),
    waypoints: [
      for (final point in options['waypoints'] as List<dynamic>? ?? const []) _point(point),
    ],
    options: _options(options),
    now: () => DateTime.fromMillisecondsSinceEpoch(clock),
  );
  final events = <List<Object?>>[];
  session.events.listen((event) {
    final line = _describe(event);
    if (line != null) events.add(line);
  });

  var line = 0;
  while (line < log.length) {
    final call = log[line++];
    clock = call['at'] as int;
    final before = '${call['op']} at line $line';
    switch (call['op']) {
      case 'start':
        final planned = (call['routes'] as List<dynamic>?)
            ?.map((index) => OamRoute.fromJson(routes[index as int]))
            .toList();
        unawaited(
          session
              .start(_point(call['from']), routes: planned)
              .then<void>((_) {}, onError: (Object _) => events.add(['start failed'])),
        );
      case 'fix':
        final [lat, lng, heading, speed] = call['fix'] as List<dynamic>;
        session.updatePosition(
          // JSON has no NaN: the recording holds null.
          GeoPoint(_number(lat) ?? double.nan, _number(lng) ?? double.nan),
          heading: _number(heading),
          speed: _number(speed),
        );
      case 'reroute':
        unawaited(session.reroute());
      case 'skip':
        session.skipWaypoint();
      case 'stop':
        session.stop();
      case 'answer':
        final request = requests[call['id'] as int];
        if (call['failed'] == true) {
          request.completeError(const SocketException('offline'));
        } else {
          try {
            final data = DirectionsResult.fromJson(call['data'] as Map<String, dynamic>);
            request.complete(data.routes.firstOrNull);
          } catch (error) {
            request.completeError(error);
          }
        }
    }

    final expected = <List<Object?>>[];
    List<dynamic>? state;
    while (line < log.length && !log[line].containsKey('op')) {
      final entry = log[line++];
      if (entry['event'] case final List<dynamic> event) expected.add(event);
      if (entry['state'] case final List<dynamic> values) state = values;
    }
    if (state != null) _expectState(session.state, state, before);
    await pumpEventQueue(times: 5);
    expect(events, expected, reason: before);
    events.clear();
  }
  session.dispose();
}

void _expectState(NavigationState state, List<dynamic> expected, String reason) {
  final actual = [
    state.status.name,
    state.isOffRoute,
    state.isRerouting,
    state.remainingDistanceMeters,
    state.remainingDurationSeconds,
    state.distanceToNextManeuverMeters,
    _type(state.nextManeuver),
    state.nextStop?.index,
  ];
  for (final (i, value) in actual.indexed) {
    final wanted = expected[i];
    expect(
      value,
      wanted is num && i != 7 ? closeTo(wanted, 0.06) : wanted,
      reason: '$reason, value $i',
    );
  }
}

List<Object?>? _describe(NavigationEvent event) => switch (event) {
  AnnouncementEvent(:final stage, :final maneuver, :final distanceMeters, :final text) => [
    'announcement',
    stage.name,
    _type(maneuver),
    distanceMeters,
    text,
  ],
  ManeuverEvent(:final maneuver, :final distanceMeters) => [
    'maneuver',
    _type(maneuver),
    distanceMeters,
  ],
  OffRouteEvent() => ['offroute'],
  ReroutingEvent() => ['rerouting'],
  ReroutedEvent(:final route) => ['rerouted', route.distanceMeters],
  WaypointEvent(:final index) => ['waypoint', index],
  ArrivalEvent() => ['arrival'],
  ProblemEvent(:final error) => [
    'error',
    switch (error.code) {
      NavigationErrorCode.alreadyStarted => 'ALREADY_STARTED',
      NavigationErrorCode.invalidPosition => 'INVALID_POSITION',
      NavigationErrorCode.gpsJump => 'GPS_JUMP',
      NavigationErrorCode.invalidRoute => 'INVALID_ROUTE',
      NavigationErrorCode.rerouteFailed => 'REROUTE_FAILED',
    },
  ],
  ProgressEvent() => null,
};

String? _type(RouteManeuver? maneuver) =>
    maneuver?.type == ManeuverType.continueOn ? 'continue' : maneuver?.type.name;

double? _number(Object? value) => (value as num?)?.toDouble();

GeoPoint _point(Object? raw) => switch (raw) {
  [final num latitude, final num longitude] => GeoPoint(latitude.toDouble(), longitude.toDouble()),
  _ => GeoPoint.fromJson(raw as Map<String, dynamic>),
};

NavigationOptions _options(Map<String, dynamic> raw) {
  const defaults = NavigationOptions();
  Duration duration(String key, Duration fallback) =>
      raw[key] == null ? fallback : Duration(milliseconds: raw[key] as int);
  return NavigationOptions(
    autoReroute: raw['autoReroute'] as bool? ?? true,
    offRouteThresholdMeters:
        _number(raw['offRouteThresholdMeters']) ?? defaults.offRouteThresholdMeters,
    offRouteWindow: duration('offRouteWindowMs', defaults.offRouteWindow),
    rerouteCooldown: duration('rerouteCooldownMs', defaults.rerouteCooldown),
    rerouteTimeout: duration('rerouteTimeoutMs', defaults.rerouteTimeout),
    arrivalRadiusMeters: _number(raw['arrivalRadiusMeters']) ?? defaults.arrivalRadiusMeters,
    maxSpeedMps: _number(raw['maxSpeedMps']) ?? defaults.maxSpeedMps,
  );
}
