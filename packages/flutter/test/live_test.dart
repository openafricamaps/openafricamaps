@Tags(['live'])
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:openafricamaps/openafricamaps.dart';

/// Calls every method on a running service that holds Mali. It only reads:
///   flutter test test/live_test.dart --dart-define=OAM_URL=http://localhost:3005
const _url = String.fromEnvironment('OAM_URL');
const _from = GeoPoint(12.6392, -8.0028);
const _to = GeoPoint(12.65, -7.98);

void main() {
  final skip = _url.isEmpty ? 'OAM_URL is not set' : null;
  late OamClient oam;
  setUp(() => oam = OamClient(baseUrl: _url));
  tearDown(() => oam.close());

  test('service', () async {
    expect((await oam.health()).data, 'ok');
    final can = (await oam.capabilities()).data;
    expect(can.has('routing'), isTrue);
    expect(can.modes, contains(TransportMode.driving));
  }, skip: skip);

  test('search', () async {
    final found = (await oam.search('pharmacie', near: _from, limit: 5)).data;
    expect(found.places, isNotEmpty);
    expect((await oam.geocode('Badalabougou', country: 'ml')).data.first.location, isNotNull);
    final typed = (await oam.autocomplete('badala', country: 'ml')).data;
    expect(typed.first.matchedSubstrings, isNotEmpty);

    final batch = (await oam.geocodeBatch(['Bamako', 'zzzzqqqq'], country: 'ml')).data;
    expect(batch.map((item) => item.index), [0, 1]);
    expect(batch.first.value, isNotEmpty);

    final here = await oam.reverse(_from, withStreet: true, lang: 'fr');
    expect(here.data.country.code.toLowerCase(), 'ml');
    expect(here.data.humanAddress, isNotEmpty);
    expect(here.attribution, isNotEmpty);
    final points = (await oam.reverseBatch([_from, const GeoPoint(0, 0)])).data;
    expect(points.first.value?.plusCode.global, isNotEmpty);
    expect(points.last.ok, isFalse);
  }, skip: skip);

  test('places', () async {
    final first = await oam.places(country: 'ml', category: 'pharmacie', limit: 3);
    expect(first.data, hasLength(3));
    final next = await oam.places(
      country: 'ml',
      category: 'pharmacie',
      limit: 3,
      cursor: first.meta.nextCursor,
    );
    expect(next.data.first.id, isNot(first.data.first.id));
    expect((await oam.place(first.data.first.id)).data.name, first.data.first.name);
    expect((await oam.categories()).data, isNotEmpty);

    final around = await oam.aggregatePlaces(center: _from, radiusMeters: 1000);
    expect(around.data.total, greaterThan(0));
    final inside = await oam.aggregatePlaces(
      polygon: const [
        GeoPoint(12.63, -8.01),
        GeoPoint(12.63, -7.99),
        GeoPoint(12.65, -7.99),
        GeoPoint(12.65, -8.01),
      ],
    );
    expect(inside.data.categories, isNotEmpty);
  }, skip: skip);

  test('geography', () async {
    expect((await oam.countries()).data.map((country) => country.code), contains('ML'));
    final mali = (await oam.country('ml')).data;
    expect(mali.timezone, 'Africa/Bamako');
    final regions = (await oam.areas('ml', level: 1)).data;
    final inside = (await oam.areas('ml', parent: regions.first.id)).data;
    expect((await oam.area(inside.first.id)).data.breadcrumb.first.id, regions.first.id);
    final quarters = await oam.localities(
      country: 'ml',
      query: 'badalabougou',
      withBoundary: true,
      limit: 1,
    );
    expect(quarters.data.first.boundary.first.first.length, greaterThan(3));
  }, skip: skip);

  test('routes', () async {
    final trip = await oam.directions(from: _from, to: _to, mode: TransportMode.motorcycle);
    final route = trip.data.routes.first;
    expect(route.points.length, greaterThan(10));
    expect(trip.meta.modeFallback, isNull);
    expect(
      (await oam.directions(
        from: _from,
        to: _to,
        via: [const GeoPoint(12.645, -7.995)],
        avoid: [AvoidFeature.unpaved],
      )).data.routes,
      isNotEmpty,
    );
    final along = await oam.placesAlongRoute(route.points, bufferMeters: 200, limit: 5);
    expect(along.data, isNotEmpty);

    final guided = (await oam.navigation(from: _from, to: _to, lang: 'fr')).data;
    expect(guided.routes.first.legs.first.maneuvers.first.instruction, isNotEmpty);
    expect((await oam.eta(from: _from, to: _to)).data.durationSeconds, greaterThan(60));

    final table = (await oam.matrix(origins: [_from, _to])).data;
    expect(table.durations[0][1], greaterThan(60));
    final tour = (await oam.optimize([_from, _to, const GeoPoint(12.62, -8.01)])).data;
    expect(tour.waypointOrder.toSet(), {0, 1, 2});
    expect((await oam.nearest(_from)).data.points, isNotEmpty);

    final start = DateTime.now();
    final track = [
      for (final (i, point) in route.points.take(20).indexed)
        TrackPoint(point, time: start.add(Duration(seconds: i * 10)), accuracyMeters: 10),
    ];
    expect((await oam.mapMatching(track)).data.segments, isNotEmpty);
    final zones = (await oam.isochrone(_from, minutes: [5, 10])).data;
    expect(zones, hasLength(2));
    expect(zones.first.rings.first.length, greaterThan(3));
  }, skip: skip);

  test('maps', () async {
    expect((await oam.mapStyles()).data.map((style) => style.id), containsAll(['light', 'dark']));
    expect((await oam.mapMetadata()).data.countries, isNotEmpty);
    await oam.offlinePacks();
    final picture = await http.get(
      Uri.parse(oam.staticMapUrl(center: _from, zoom: 14, markers: [_from], path: [_from, _to])),
    );
    expect(picture.headers['content-type'], 'image/png');
    for (final address in [oam.styleUrl(), oam.legalUrl]) {
      expect((await http.get(Uri.parse(address))).statusCode, 200, reason: address);
    }
  }, skip: skip);

  test('a refusal explains itself', () async {
    await expectLater(
      oam.place('n0'),
      throwsA(
        isA<OamApiException>()
            .having((e) => e.status, 'status', 404)
            .having((e) => e.docs, 'docs', isNotNull),
      ),
    );
  }, skip: skip);

  test('a whole guided drive', () async {
    // One point every 5 seconds, 50 m apart: 36 km/h.
    var clock = DateTime(2026, 1, 1, 9);
    final session = NavigationSession(
      oam,
      now: () => clock,
      destination: _to,
      options: const NavigationOptions(mode: TransportMode.motorcycle, lang: 'fr'),
    );
    final spoken = <String>[];
    var arrived = false;
    session.events.listen((event) {
      if (event case AnnouncementEvent(:final text?)) spoken.add(text);
      if (event is ArrivalEvent) arrived = true;
    });
    await session.start(_from);
    final line = RouteDrive(session.route!.points);
    for (double meters = 0; meters < line.lengthMeters + 50; meters += 50) {
      clock = clock.add(const Duration(seconds: 5));
      session.updatePosition(line.at(meters).point);
      await pumpEventQueue(times: 1);
    }
    expect(session.state.status, NavigationStatus.arrived);
    expect(arrived, isTrue);
    expect(spoken.length, greaterThan(3));
    session.dispose();
  }, skip: skip);
}
