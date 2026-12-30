import 'dart:math';

import 'geometry.dart';
import 'models.dart';

enum AnnouncementStage { far, near, now }

class Step {
  Step(this.maneuver, this.along);

  final RouteManeuver maneuver;

  /// Distance from the start of the leg, in metres.
  final double along;
  final Set<AnnouncementStage> fired = {};
}

class Match {
  const Match(this.along, this.lateral);

  /// Distance from the start of the leg to the projected point.
  final double along;

  /// Distance from the position to the line.
  final double lateral;
}

/// One route between two consecutive stops, measured once.
class RouteLine {
  RouteLine._(this.route, this.points, this.cumulative);

  /// Null when the route cannot be followed.
  static RouteLine? measure(OamRoute route) {
    final points = route.points;
    if (route.legs.length > 1 ||
        points.length < 2 ||
        !points.every((point) => point.isValid)) {
      return null;
    }
    final cumulative = [0.0];
    for (var i = 1; i < points.length; i++) {
      cumulative.add(
        cumulative[i - 1] + distanceMeters(points[i - 1], points[i]),
      );
    }
    final line = RouteLine._(route, points, cumulative);
    final maneuvers = route.legs.isEmpty
        ? const <RouteManeuver>[]
        : route.legs.first.maneuvers;
    final positions = line._placeManeuvers(maneuvers);
    line._timeline = line._buildTimeline(maneuvers, positions);
    for (final (i, maneuver) in maneuvers.indexed) {
      final along = positions[i];
      if (along != null) line.steps.add(Step(maneuver, along));
    }
    return line;
  }

  final OamRoute route;
  final List<GeoPoint> points;

  /// Distance from the start of the leg to each point.
  final List<double> cumulative;
  final List<Step> steps = [];

  /// Planned seconds elapsed at given distances, for the arrival time.
  late final List<({double along, double seconds})> _timeline;

  double get total => cumulative.last;

  /// Closest point of segment [i], restricted to the part between [from] and [to].
  Match project(int i, GeoPoint position, double from, double to) {
    final a = points[i];
    final b = points[i + 1];
    final start = cumulative[i];
    final length = cumulative[i + 1] - start;
    var t = 0.0;
    if (length > 0) {
      final segment = offsetMeters(a, b);
      final target = offsetMeters(a, position);
      t = (target.x * segment.x + target.y * segment.y) / (length * length);
      final low = _clamp((from - start) / length, 0, 1);
      final high = _clamp((to - start) / length, 0, 1);
      t = _clamp(t, low, high);
    }
    return Match(
      start + t * length,
      distanceMeters(interpolate(a, b, t), position),
    );
  }

  double secondsAt(double along) {
    for (var i = 1; i < _timeline.length; i++) {
      final a = _timeline[i - 1];
      final b = _timeline[i];
      if (along <= b.along) {
        final ratio = (along - a.along) / (b.along - a.along);
        return a.seconds + max(0, ratio) * (b.seconds - a.seconds);
      }
    }
    return _timeline.last.seconds;
  }

  GeoPoint pointAt(double along) {
    final i = _segmentAt(along);
    final length = cumulative[i + 1] - cumulative[i];
    final t = length > 0 ? _clamp((along - cumulative[i]) / length, 0, 1) : 0.0;
    return interpolate(points[i], points[i + 1], t);
  }

  double headingGap(double along, double? course) {
    if (course == null) return 0;
    final i = _segmentAt(along);
    return angleBetween(course, bearingDegrees(points[i], points[i + 1]));
  }

  int _segmentAt(double along) {
    var i = 0;
    while (i < points.length - 2 && cumulative[i + 1] < along) {
      i++;
    }
    return i;
  }

  /// Finds where each manoeuvre sits on the line (null = not on it).
  ///
  /// `distanceMeters` cannot simply be added up: the API trims both ends of the
  /// geometry and absorbs micro-manoeuvres. The location alone is not enough
  /// either when the route goes twice through the same junction. So every pass
  /// near the location is a candidate, and the ordered combination whose gaps
  /// best fit the announced distances wins.
  List<double?> _placeManeuvers(List<RouteManeuver> maneuvers) {
    var previous = [const _Option(0, 0, null, -1)];
    var announced = 0.0;
    for (final (index, maneuver) in maneuvers.indexed) {
      announced += max(0, maneuver.distanceMeters);
      final places = switch (maneuver.type) {
        ManeuverType.depart when index == 0 => [0.0],
        ManeuverType.arrive => [total],
        _ => _passesNear(maneuver.location),
      };
      final options = <_Option>[];
      for (final along in places) {
        _Option? best;
        for (final from in previous) {
          if (from.along > along + 1) continue;
          final cost = from.cost + (along - from.along - announced).abs();
          if (best == null || cost < best.cost) {
            best = _Option(along, cost, from, index);
          }
        }
        if (best != null) options.add(best);
      }
      // Cut off with the trimmed ends: skip it, its distance goes to the next one.
      if (options.isEmpty) continue;
      previous = options;
      announced = 0;
    }

    final positions = List<double?>.filled(maneuvers.length, null);
    _Option? option = previous.reduce((a, b) => b.cost < a.cost ? b : a);
    while (option != null && option.index >= 0) {
      positions[option.index] = option.along;
      option = option.from;
    }
    return positions;
  }

  /// Distances along the leg at which the line passes through [location].
  List<double> _passesNear(GeoPoint? location) {
    if (location == null || !location.isValid) return const [];
    // Manoeuvres normally sit on a vertex; the wider search is for approximate ones.
    for (final tolerance in const [5, 30]) {
      final margin = tolerance / 100000;
      final found = <double>[];
      Match? current;
      for (var i = 0; i < points.length - 1; i++) {
        final a = points[i].latitude;
        final b = points[i + 1].latitude;
        final nearby =
            location.latitude >= min(a, b) - margin &&
            location.latitude <= max(a, b) + margin;
        final match = nearby ? project(i, location, 0, total) : null;
        if (match != null && match.lateral <= tolerance) {
          // A U-turn passes twice on consecutive segments: two distinct passes.
          if (current != null && match.along - current.along > 2 * tolerance) {
            found.add(current.along);
            current = match;
          } else if (current == null || match.lateral < current.lateral) {
            current = match;
          }
        } else if (current != null) {
          found.add(current.along);
          current = null;
        }
      }
      if (current != null) found.add(current.along);
      // Clamped to an end = beyond the line, i.e. trimmed off by the API.
      final inside = tolerance == 5
          ? found
          : [
              for (final along in found)
                if (along > 0 && along < total) along,
            ];
      if (inside.isNotEmpty) return inside;
    }
    return const [];
  }

  /// Planned time along the leg. Step durations give the shape (a paved avenue
  /// is faster than a dirt street), the route duration gives the total: the API
  /// rounds each step up to 10 s, so their sum overshoots.
  List<({double along, double seconds})> _buildTimeline(
    List<RouteManeuver> maneuvers,
    List<double?> positions,
  ) {
    final duration = max(0.0, route.durationSeconds);
    final timeline = [(along: 0.0, seconds: 0.0)];
    void push(double along, double weight) {
      final last = timeline.last;
      final length = along - last.along;
      if (length <= 0) return;
      final seconds = weight > 0 ? weight : length / total * duration;
      timeline.add((along: along, seconds: last.seconds + seconds));
    }

    var carried = 0.0;
    for (final (i, maneuver) in maneuvers.indexed) {
      carried += max(0, maneuver.durationSeconds);
      final along = positions[i];
      if (along == null) continue;
      push(along, carried);
      carried = 0;
    }
    push(total, 0);

    final sum = timeline.last.seconds;
    final scale = sum > 0 ? duration / sum : 0.0;
    return [
      for (final (:along, :seconds) in timeline)
        (along: along, seconds: seconds * scale),
    ];
  }
}

class _Option {
  const _Option(this.along, this.cost, this.from, this.index);

  final double along;
  final double cost;
  final _Option? from;
  final int index;
}

double _clamp(double value, double low, double high) =>
    min(high, max(low, value));
