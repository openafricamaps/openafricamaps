import 'dart:math';

import 'models.dart';

const _metersPerDegree = 111195;

/// Local plane in metres: exact enough at the scale of a street.
({double x, double y}) offsetMeters(GeoPoint from, GeoPoint to) {
  final midLatitude = (from.latitude + to.latitude) / 2 * (pi / 180);
  return (
    x: (to.longitude - from.longitude) * _metersPerDegree * cos(midLatitude),
    y: (to.latitude - from.latitude) * _metersPerDegree,
  );
}

double distanceMeters(GeoPoint a, GeoPoint b) {
  final (:x, :y) = offsetMeters(a, b);
  return sqrt(x * x + y * y);
}

/// Degrees clockwise from north.
double bearingDegrees(GeoPoint a, GeoPoint b) {
  final (:x, :y) = offsetMeters(a, b);
  return (atan2(x, y) * 180 / pi + 360) % 360;
}

double angleBetween(double a, double b) {
  final gap = (a - b).abs() % 360;
  return gap > 180 ? 360 - gap : gap;
}

GeoPoint interpolate(GeoPoint a, GeoPoint b, double t) => GeoPoint(
  a.latitude + t * (b.latitude - a.latitude),
  a.longitude + t * (b.longitude - a.longitude),
);
