import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:oam_delivery/common/go.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:openafricamaps/openafricamaps.dart' show GeoPoint;

String plain(String text) => text.replaceAll(RegExp('[\u00a0\u202f]'), ' ');

void main() {
  setUpAll(() => initializeDateFormatting('fr'));

  test('les montants se lisent par milliers', () {
    expect(plain(francs(950)), '950 F');
    expect(plain(francs(12500)), '12 500 F');
    expect(plain(count(-1200)), '-1 200');
  });

  test('une distance change d’unité avant le kilomètre', () {
    expect(plain(distance(44)), '40 m');
    expect(plain(distance(949)), '950 m');
    expect(plain(distance(1040)), '1 km');
    expect(plain(distance(3260)), '3,3 km');
    expect(plain(distance(12600)), '13 km');
  });

  test('une durée ne dit jamais zéro minute', () {
    expect(plain(minutes(0)), '1 min');
    expect(plain(minutes(61)), '2 min');
    expect(plain(minutes(3600)), '1 h');
    expect(plain(minutes(3900)), '1 h 05');
  });

  test('un numéro malien se lit par paires, un autre reste tel quel', () {
    expect(plain(phone('+22376123456')), '76 12 34 56');
    expect(phone('+33612345678'), '+33612345678');
  });

  test('un jour récent a un nom', () {
    final now = DateTime(2026, 5, 3, 0, 30);
    expect(day(DateTime(2026, 5, 3), now: now), 'Aujourd’hui');
    expect(day(DateTime(2026, 5, 2, 23, 50), now: now), 'Hier');
    expect(day(DateTime(2026, 4, 28), now: now), 'mardi 28 avril');
  });

  test('un point devant est à la bonne distance, dans la bonne direction', () {
    const from = GeoPoint(12.6392, -8.0029);
    final east = ahead(from, 90, 100);
    expect(metersBetween(from, east), closeTo(100, 0.5));
    expect(east.latitude, closeTo(from.latitude, 1e-6));
    expect(east.longitude, greaterThan(from.longitude));
  });

  test('un nom devient un identifiant stable', () {
    expect(slug('Riz au gras'), 'riz-au-gras');
    expect(slug('Épicerie Djigui'), 'epicerie-djigui');
    expect(slug('Pain (0,5 kg)'), 'pain-0-5-kg');
  });
}
