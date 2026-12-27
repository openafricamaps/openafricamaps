import 'dart:math';

import 'package:intl/intl.dart';
import 'package:openafricamaps/openafricamaps.dart' show GeoPoint;

// Des espaces insécables : un montant ne se coupe pas en fin de ligne.
const _thin = '\u202f';
const _nbsp = '\u00a0';

String count(num value) {
  final digits = value.round().abs().toString();
  final grouped = digits.replaceAllMapped(RegExp(r'\B(?=(\d{3})+$)'), (_) => _thin);
  return value < 0 ? '-$grouped' : grouped;
}

String francs(num value) =>
    '${count(value)}$_nbsp'
    'F';

/// Pour la voix et les lecteurs d'écran.
String spokenFrancs(num value) => '${value.round()} francs';

String distance(num meters) {
  if (meters < 950) return '${(meters / 10).round() * 10}${_nbsp}m';
  final km = meters / 1000;
  return '${km.toStringAsFixed(km < 10 ? 1 : 0).replaceFirst(RegExp(r'\.0$'), '').replaceFirst('.', ',')}${_nbsp}km';
}

String minutes(num seconds) {
  final total = (seconds / 60).ceil().clamp(1, 100000);
  if (total < 60) return '$total${_nbsp}min';
  final rest = total % 60;
  return '${total ~/ 60}${_nbsp}h${rest == 0 ? '' : '$_nbsp${rest.toString().padLeft(2, '0')}'}';
}

String weight(int grams) => grams < 1000
    ? '$grams${_nbsp}g'
    : '${(grams / 1000).toStringAsFixed(grams % 1000 == 0 ? 0 : 1).replaceFirst('.', ',')}${_nbsp}kg';

String clock(DateTime at) => DateFormat('HH:mm').format(at.toLocal());

String day(DateTime at, {DateTime? now}) {
  final local = at.toLocal();
  final today = now ?? DateTime.now();
  final days = DateTime(
    today.year,
    today.month,
    today.day,
  ).difference(DateTime(local.year, local.month, local.day)).inDays;
  if (days == 0) return 'Aujourd’hui';
  if (days == 1) return 'Hier';
  return DateFormat('EEEE d MMMM', 'fr').format(local);
}

/// « 76 12 34 56 ». Le serveur rend `+22376123456`.
String phone(String raw) {
  final local = raw.replaceFirst(RegExp(r'^\+223'), '').replaceAll(RegExp(r'\D'), '');
  return local.length == 8
      ? local.replaceAllMapped(RegExp(r'\d{2}(?=\d)'), (pair) => '${pair[0]}$_nbsp')
      : raw;
}

String plural(int value, String one, String many) => '${count(value)}$_nbsp${value > 1 ? many : one}';

const _earth = 6371000.0;
double _rad(double degrees) => degrees * pi / 180;

/// Le SDK a la même fonction, mais ne l'exporte pas.
double metersBetween(GeoPoint a, GeoPoint b) {
  final x = _rad(b.longitude - a.longitude) * cos(_rad((a.latitude + b.latitude) / 2));
  final y = _rad(b.latitude - a.latitude);
  return sqrt(x * x + y * y) * _earth;
}

/// Le point à [meters] de [from], dans la direction [bearing].
GeoPoint ahead(GeoPoint from, double bearing, double meters) {
  final turn = _rad(bearing);
  return GeoPoint(
    from.latitude + meters * cos(turn) / _earth * 180 / pi,
    from.longitude + meters * sin(turn) / (_earth * cos(_rad(from.latitude))) * 180 / pi,
  );
}
