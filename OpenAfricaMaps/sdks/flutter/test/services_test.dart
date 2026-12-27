import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:openafricamaps/openafricamaps.dart';

const _bamako = GeoPoint(12.6392, -8.0028);

void main() {
  late http.Request sent;

  OamClient answering(Object? data) => OamClient(
    baseUrl: 'https://maps.test',
    httpClient: MockClient((request) async {
      sent = request;
      return http.Response.bytes(utf8.encode(jsonEncode({'data': data})), 200);
    }),
  );
  Object? body() => jsonDecode(sent.body);

  test('sends zones of the three kinds, outlines closed', () async {
    final answer = await answering([
      {
        'point': '0',
        'inside': <String>[],
        'nearest': {'zone': 'depot', 'distanceMeters': 120},
      },
    ]).geofence(
      points: [_bamako],
      zones: [
        GeofenceZone.area('commune', 'commune-i'),
        GeofenceZone.circle('depot', _bamako, radiusMeters: 200),
        GeofenceZone.polygon('marche', const [GeoPoint(0, 0), GeoPoint(0, 1), GeoPoint(1, 1)]),
      ],
    );
    expect(sent.url.path, '/v1/regions/geofence');
    final zones = (body()! as Map)['zones'] as List;
    expect(zones[0], {'id': 'commune', 'area': 'commune-i'});
    expect((zones[1] as Map)['radiusMeters'], 200);
    expect(((zones[2] as Map)['polygon'] as Map)['coordinates'], [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
      ],
    ]);
    expect(answer.data.single.nearest, (zone: 'depot', distanceMeters: 120.0));
  });

  test('sends the vehicles and the stops of a fleet', () async {
    final answer = await answering({
      'tours': <Object>[],
      'unassigned': [
        {'stop': 'a', 'reason': 'NO_ROOM'},
      ],
      'unusedVehicles': ['moto'],
      'totals': {'distanceMeters': 0, 'travelSeconds': 0, 'durationSeconds': 0},
      'engine': 'osrm',
    }).optimizeFleet(
      vehicles: const [FleetVehicle(id: 'moto', start: _bamako, capacity: 5)],
      stops: [
        FleetStop(
          id: 'a',
          at: _bamako,
          serviceTime: const Duration(minutes: 5),
          notBefore: DateTime.utc(2026, 1, 1, 9),
        ),
      ],
      withLines: false,
    );
    expect(body(), {
      'vehicles': [
        {'id': 'moto', 'start': _bamako.toJson(), 'capacity': 5},
      ],
      'stops': [
        {'id': 'a', ..._bamako.toJson(), 'serviceSeconds': 300, 'notBefore': '2026-01-01T09:00:00.000Z'},
      ],
      'geometry': false,
    });
    expect(answer.data.unassigned.single, (stop: 'a', reason: 'NO_ROOM'));
  });

  test('asks for one locality, with its outline only when told to', () async {
    final quarter = {
      'id': 'l 1',
      'name': 'Badalabougou',
      'slug': 'badalabougou',
      'kind': 'QUARTER',
      'boundary': null,
      'boundaryIsApproximate': false,
    };
    final answer = await answering(quarter).locality('l 1', withBoundary: true);
    expect(sent.url.toString(), 'https://maps.test/v1/regions/localities/l%201?geometry=true');
    expect(answer.data.name, 'Badalabougou');
    expect(answer.data.boundary, isEmpty);
    await answering(quarter).locality('l1');
    expect(sent.url.hasQuery, isFalse);
  });

  test('sends the stops that must come before others', () async {
    final tour = {
      'route': {
        'distanceMeters': 0,
        'durationSeconds': 0,
        'geometry': {'type': 'LineString', 'coordinates': <Object>[]},
        'legs': <Object>[],
      },
      'waypointOrder': [0, 1, 2],
      'waypoints': <Object>[],
      'engine': 'osrm',
    };
    await answering(tour).optimize([_bamako, _bamako, _bamako], before: [(1, 2)]);
    expect((body()! as Map)['before'], [
      [1, 2],
    ]);
    await answering(tour).optimize([_bamako, _bamako]);
    expect((body()! as Map).keys, ['waypoints']);
  });

  test('asks for a precise Plus Code only when told to', () async {
    final code = {
      'code': '7C4HJXQW+MV',
      'shortCode': null,
      'location': _bamako.toJson(),
      'bbox': [0, 0, 1, 1],
    };
    await answering(code).encodePlusCode(_bamako);
    expect(sent.url.queryParameters.keys, ['at']);
    await answering(code).encodePlusCode(_bamako, near: _bamako, precise: true);
    expect(sent.url.queryParameters['length'], '11');
  });

  group('adapters', () {
    test('write the line of Google with its published example', () {
      expect(
        encodePolyline(const [
          GeoPoint(38.5, -120.2),
          GeoPoint(40.7, -120.95),
          GeoPoint(43.252, -126.453),
        ]),
        r'_p~iF~ps|U_ulLnnqC_mqNvxq`@',
      );
    });

    test('answer in the shape of Google', () async {
      final found = await GoogleMapsAdapter(
        answering([
          {
            'source': 'osm',
            'type': 'street',
            'name': 'Rue 14',
            'displayName': 'Rue 14, Hamdallaye, Bamako',
            'id': 'w1',
            'location': _bamako.toJson(),
          },
        ]),
      ).placeAutocomplete(input: 'rue 14', language: 'fr-FR');
      expect(sent.url.queryParameters['lang'], 'fr');
      final prediction = (found['predictions'] as List).single as Map;
      expect(prediction['structured_formatting'], {
        'main_text': 'Rue 14',
        'secondary_text': 'Hamdallaye, Bamako',
      });
      expect((await GoogleMapsAdapter(answering(<Object>[])).geocode(address: 'x'))['status'], 'ZERO_RESULTS');
    });

    test('pick the points of a Mapbox matrix', () async {
      await MapboxAdapter(
        answering({
          'origins': <Object>[],
          'destinations': <Object>[],
          'durations': [
            [60],
          ],
          'distances': [
            [1],
          ],
          'engine': 'osrm',
        }),
      ).getMatrix(const [GeoPoint(12, -8), GeoPoint(13, -7)], sources: [1], destinations: [0]);
      expect(sent.url.queryParameters['origins'], '13.0,-7.0');
      expect(sent.url.queryParameters['destinations'], '12.0,-8.0');
    });
  });

  group('OamSearchField', () {
    Widget app(Widget child) => MaterialApp(home: Scaffold(body: child));
    final rue = {
      'source': 'osm',
      'type': 'street',
      'name': 'Rue 14',
      'displayName': 'Rue 14, Hamdallaye',
      'location': _bamako.toJson(),
    };

    testWidgets('suggests once the user pauses, and gives back the choice', (tester) async {
      var calls = 0;
      OamSuggestion? chosen;
      await tester.pumpWidget(
        app(
          OamSearchField(
            client: OamClient(
              baseUrl: 'https://maps.test',
              httpClient: MockClient((_) async {
                calls++;
                return http.Response(jsonEncode({'data': [rue]}), 200);
              }),
            ),
            onSelected: (value) => chosen = value,
          ),
        ),
      );
      await tester.enterText(find.byType(TextField), 'ru');
      await tester.pump(const Duration(seconds: 1));
      expect(calls, 0);
      await tester.enterText(find.byType(TextField), 'rue');
      await tester.pump(const Duration(milliseconds: 100));
      await tester.enterText(find.byType(TextField), 'rue 14');
      await tester.pump(const Duration(seconds: 1));
      await tester.pump();
      expect(calls, 1);
      expect(find.text('Hamdallaye'), findsOneWidget);
      await tester.tap(find.text('Rue 14'));
      await tester.pump();
      expect(chosen?.point, _bamako);
      expect(find.text('Rue 14, Hamdallaye'), findsOneWidget);
    });

    testWidgets('uses the fallback without a network, else reports', (tester) async {
      Object? error;
      Widget field(List<OamSuggestion> Function(String, GeoPoint?)? fallback) => app(
        OamSearchField(
          key: ValueKey(fallback == null),
          client: OamClient(
            baseUrl: 'https://maps.test',
            httpClient: MockClient((_) async => throw http.ClientException('offline')),
          ),
          onSelected: (_) {},
          fallback: fallback,
          onError: (value) => error = value,
        ),
      );
      await tester.pumpWidget(
        field((text, _) => [OamSuggestion(name: 'Trouvé $text', point: _bamako)]),
      );
      await tester.enterText(find.byType(TextField), 'marche');
      await tester.pump(const Duration(seconds: 1));
      await tester.pump();
      expect(find.text('Trouvé marche'), findsOneWidget);
      expect(error, isNull);

      await tester.pumpWidget(field(null));
      await tester.enterText(find.byType(TextField), 'marche');
      await tester.pump(const Duration(seconds: 1));
      await tester.pump();
      expect(error, isA<http.ClientException>());
    });
  });

  testWidgets('OamPlacesList says what is known of each place', (tester) async {
    final place = Place.fromJson({
      'id': 'n1',
      'name': 'Pharmacie du Fleuve',
      'location': _bamako.toJson(),
      'address': 'Rue 14',
      'isOpenNow': true,
      'distanceMeters': 1234,
    });
    Place? tapped;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: OamPlacesList(places: [place], openLabel: 'Ouvert', onTap: (value) => tapped = value),
        ),
      ),
    );
    expect(find.text('Rue 14 · Ouvert'), findsOneWidget);
    expect(find.text('1.2 km'), findsOneWidget);
    await tester.tap(find.text('Pharmacie du Fleuve'));
    expect(tapped?.id, 'n1');
  });
}
