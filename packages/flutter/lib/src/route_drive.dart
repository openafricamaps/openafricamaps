import 'geometry.dart';
import 'models.dart';

/// Positions along a line, to try a navigation without moving:
///
/// ```dart
/// final drive = RouteDrive(session.route!.points);
/// final (:point, :heading) = drive.at(120);
/// session.updatePosition(point, heading: heading, speed: 10);
/// ```
class RouteDrive {
  RouteDrive(this.points) : assert(points.length > 1), _cumulative = [0] {
    for (var i = 1; i < points.length; i++) {
      _cumulative.add(
        _cumulative.last + distanceMeters(points[i - 1], points[i]),
      );
    }
  }

  final List<GeoPoint> points;
  final List<double> _cumulative;

  double get lengthMeters => _cumulative.last;

  /// Where a vehicle is after [meters], and the way it faces in degrees.
  ({GeoPoint point, double heading}) at(double meters) {
    var i = 0;
    while (i < points.length - 2 && _cumulative[i + 1] < meters) {
      i++;
    }
    final length = _cumulative[i + 1] - _cumulative[i];
    final t = length > 0
        ? ((meters - _cumulative[i]) / length).clamp(0.0, 1.0)
        : 0.0;
    return (
      point: interpolate(points[i], points[i + 1], t),
      heading: bearingDegrees(points[i], points[i + 1]),
    );
  }
}
