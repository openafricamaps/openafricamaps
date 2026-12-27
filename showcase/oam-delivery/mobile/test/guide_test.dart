import 'package:flutter_test/flutter_test.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/data/services/gps.dart';
import 'package:oam_delivery/features/courier/guide.dart';
import 'package:openafricamaps/openafricamaps.dart' show GeoPoint, RouteManeuver;

import 'support/samples.dart';

/// 1 km vers le nord, puis 500 m vers l'est : deux rues, un virage à droite.
const _corner = GeoPoint(12.62899, -8.01);
const _end = GeoPoint(12.62899, -8.0054);

Json _maneuver(String type, GeoPoint at, double meters, String text, [String? modifier, String? street]) => {
  'streetName': street,
  'type': type,
  'modifier': modifier,
  'location': at.toJson(),
  'distanceMeters': meters,
  'durationSeconds': meters / 8,
  'instruction': text,
  'voiceInstruction': text,
};

Json _answer() => {
  'data': {
    'routes': [
      {
        'distanceMeters': 1500,
        'durationSeconds': 190,
        'geometry': {
          'type': 'LineString',
          'coordinates': [
            [-8.01, 12.62],
            [-8.01, _corner.latitude],
            [_end.longitude, _end.latitude],
          ],
        },
        'legs': [
          {
            'distanceMeters': 1500,
            'durationSeconds': 190,
            'maneuvers': [
              _maneuver('depart', const GeoPoint(12.62, -8.01), 0, 'Partez vers le nord'),
              _maneuver(
                'turn',
                _corner,
                1000,
                'Dans 1 kilomètre, tu tournes à droite',
                'right',
                'Avenue Al Quds',
              ),
              _maneuver('arrive', _end, 500, 'Vous êtes arrivé'),
            ],
          },
        ],
      },
    ],
  },
};

void main() {
  final stopHere = TourStop.fromJson({
    ...stop('dropoff:o1', [stopOrder('o1', 'K4 27')]),
    'place': {...home, ..._end.toJson()},
  });
  late DateTime now;
  late List<String> said;
  Fix at(double latitude, double longitude, {double heading = 0}) =>
      (point: GeoPoint(latitude, longitude), heading: heading, speed: 10, accuracy: 5, at: now);
  Guide open(Future<Json> Function(String, GeoPoint) load) =>
      Guide(stop: stopHere, load: load, say: said.add, now: () => now);

  setUp(() {
    now = DateTime(2026, 5, 3, 12);
    said = [];
  });

  Future<void> drive(Guide guide, {double until = 1500}) async {
    for (var meters = 0.0; meters <= until; meters += 10) {
      now = now.add(const Duration(seconds: 1));
      guide.move(
        meters <= 1000
            ? at(12.62 + meters / 111195, -8.01)
            : at(_corner.latitude, -8.01 + (meters - 1000) / 108500, heading: 90),
      );
      await pumpEventQueue(times: 1);
    }
    await pumpEventQueue();
  }

  test('annonce le virage avec sa distance, puis l’arrivée par son nom', () async {
    final asked = <String>[];
    final guide = open((id, from) async {
      asked.add(id);
      return _answer();
    });
    await guide.start(at(12.62, -8.01));
    expect(asked, ['dropoff:o1']);
    expect(guide.route, hasLength(3));
    await drive(guide);
    final turns = said.where((text) => text.contains('tournez à droite')).toList();
    expect(turns, isNotEmpty);
    expect(turns.first, 'Dans 200 mètres, tournez à droite sur l’avenue Al Quds.');
    expect(said, contains('Tournez à droite sur l’avenue Al Quds.'), reason: 'au carrefour, sans distance');
    expect(guide.arrived.value, isTrue);
    expect(said.last, 'Vous êtes arrivé chez Awa Traoré.');
    expect(said.where((text) => text.contains('arrivé chez')), hasLength(1));
    guide.dispose();
  });

  test('chaque manœuvre se dit au « vous », sans distance figée', () {
    String words(String type, [String? modifier, String? street, int? exit]) => turnWords(
      RouteManeuver.fromJson({
        ..._maneuver(type, _corner, 80, 'Dans 300 mètres, tu…', modifier, street),
        'exit': exit,
      }),
      'La Cuvette',
    );
    expect(words('turn', 'uturn', 'Rue 40'), 'Faites demi-tour sur la rue 40');
    expect(words('ramp', 'right', 'Boulevard du Peuple'), 'Serrez à droite sur le boulevard du Peuple');
    expect(words('turn', 'slight left'), 'Serrez à gauche');
    expect(words('turn', 'straight', 'RN 7'), 'Continuez tout droit sur RN 7');
    expect(words('roundabout', 'right', null, 2), 'Au rond-point, prenez la sortie 2');
    expect(words('arrive', 'left', 'Rue 12'), 'Vous arrivez à La Cuvette');
  });

  test('sans réseau hors du trajet, garde le trajet et le dit', () async {
    var calls = 0;
    final guide = open((_, _) async => ++calls == 1 ? _answer() : throw const OfflineException());
    await guide.start(at(12.62, -8.01));
    await drive(guide, until: 300);
    // Une rue parallèle, à 200 m.
    for (var i = 0; i < 12; i++) {
      now = now.add(const Duration(seconds: 1));
      guide.move(at(12.6227 + i * 0.00009, -8.0082));
      await pumpEventQueue();
    }
    expect(calls, greaterThan(1));
    expect(guide.problem.value, GuideProblem.offline);
    expect(guide.route, hasLength(3));
    guide.dispose();
  });

  test('aucune route : c’est dit, rien n’est inventé', () async {
    final guide = open(
      (_, _) async => {
        'data': {'routes': <Object?>[]},
      },
    );
    await guide.start(at(12.62, -8.01));
    expect(guide.problem.value, GuideProblem.noRoute);
    expect(guide.route, isEmpty);
    guide.dispose();
  });
}
