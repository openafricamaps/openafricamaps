import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:openafricamaps/openafricamaps.dart';

const _bamako = GeoPoint(12.6392, -8.0028);

void main() {
  late List<http.Request> sent;

  OamClient client(
    List<http.Response> answers, {
    String baseUrl = 'https://maps.test/',
    String? apiKey,
  }) {
    sent = [];
    return OamClient(
      baseUrl: baseUrl,
      apiKey: apiKey,
      httpClient: MockClient((request) async {
        sent.add(request);
        return answers[sent.length - 1 < answers.length ? sent.length - 1 : answers.length - 1];
      }),
    );
  }

  http.Response json(Object body, [int status = 200, Map<String, String> headers = const {}]) =>
      http.Response.bytes(utf8.encode(jsonEncode(body)), status, headers: headers);
  http.Response empty() => json({'data': <Object>[], 'meta': <String, Object>{}});

  test('writes the address the API expects', () async {
    await client([empty()]).places(
      query: 'pharmacie',
      near: _bamako,
      radiusMeters: 500,
      bounds: const GeoBounds(west: -8.1, south: 12.5, east: -7.9, north: 12.7),
      openNow: true,
    );
    expect(sent.single.url.path, '/v1/places');
    expect(sent.single.url.queryParameters, {
      'q': 'pharmacie',
      'near': '12.6392,-8.0028',
      'radius': '500',
      'bbox': '-8.1,12.5,-7.9,12.7',
      'openNow': 'true',
    });
  });

  test('accepts an address that already ends with /v1', () {
    expect(client([], baseUrl: ' https://maps.test/v1/ ').baseUrl, 'https://maps.test/v1');
  });

  test('sends the key in a header, and in the address of maps only', () async {
    final oam = client([empty()], apiKey: ' secret ');
    await oam.countries();
    expect(sent.single.headers['Authorization'], 'Bearer secret');
    expect(sent.single.url.toString(), isNot(contains('secret')));
    expect(oam.styleUrl('dark', 'fr'), 'https://maps.test/v1/maps/styles/dark?lang=fr&key=secret');
  });

  test('sends waypoints in the body and leaves out what is not set', () async {
    final oam = client([
      json({
        'data': {'routes': <Object>[], 'engine': 'osrm'},
      }),
    ]);
    await oam.directions(
      from: _bamako,
      to: const GeoPoint(12.65, -7.98),
      via: [const GeoPoint(12.64, -7.99)],
      mode: TransportMode.motorcycle,
    );
    final body = jsonDecode(sent.single.body) as Map<String, dynamic>;
    expect(body.keys, ['waypoints', 'mode']);
    expect(body['waypoints'], hasLength(3));
  });

  test('retries a busy service, then gives its error', () async {
    final busy = json({
      'error': {'code': 'RATE_LIMITED', 'message': 'Slow down', 'requestId': 'req_1'},
    }, 429);
    final oam = client([busy, busy, empty()]);
    expect((await oam.countries()).data, isEmpty);
    expect(sent, hasLength(3));

    final refused = client([busy]);
    await expectLater(
      refused.countries(),
      throwsA(
        isA<OamApiException>()
            .having((e) => e.code, 'code', 'RATE_LIMITED')
            .having((e) => e.requestId, 'requestId', 'req_1'),
      ),
    );
    expect(sent, hasLength(3));
  });

  test('does not retry a wrong request, and survives a page that is not JSON', () async {
    final oam = client([http.Response('<html>Bad gateway</html>', 502)]);
    await expectLater(
      oam.countries(),
      throwsA(isA<OamApiException>().having((e) => e.code, 'code', 'HTTP_502')),
    );
    expect(sent, hasLength(1));

    await expectLater(
      client([http.Response('<html>Wi-Fi login</html>', 200)]).countries(),
      throwsA(isA<OamApiException>().having((e) => e.code, 'code', 'INVALID_RESPONSE')),
    );
  });

  test('keeps accents', () async {
    final oam = client([
      json({
        'data': [
          {'id': '1', 'name': 'École Ségou', 'slug': 'ecole'},
        ],
      }),
    ]);
    expect((await oam.categories()).data.single.name, 'École Ségou');
  });

  test('refuses a zone without a centre or an outline', () {
    expect(() => client([]).aggregatePlaces(), throwsArgumentError);
  });
}
