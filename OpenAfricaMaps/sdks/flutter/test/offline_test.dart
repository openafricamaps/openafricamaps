import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:openafricamaps/offline.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:sqlite3/sqlite3.dart';

const _bamako = GeoPoint(12.6392, -8.0028);

void main() {
  late Directory folder;
  late List<int> map;
  late List<int> search;
  late List<http.Request> sent;

  setUp(() {
    folder = Directory.systemTemp.createTempSync('oam-offline');
    map = List.generate(50000, (i) => i % 251);
    search = _searchDatabase(folder);
    sent = [];
  });
  tearDown(() {
    // Windows keeps the file of an open database: the areas close first.
    addTearDown(() => folder.deleteSync(recursive: true));
  });

  OfflinePack pack({String createdAt = '2026-01-01T00:00:00.000Z'}) => OfflinePack.fromJson({
    'id': 'bamako',
    'name': 'Bamako',
    'bbox': [-8.12, 12.52, -7.88, 12.72],
    'maxzoom': 14,
    'sizeBytes': map.length,
    'sha256': '${sha256.convert(map)}',
    'createdAt': createdAt,
    'search': {'sizeBytes': search.length, 'sha256': '${sha256.convert(search)}'},
  });

  /// [mapBody] replaces the answer for the map file.
  OfflineMaps maps({http.StreamedResponse Function(http.Request)? mapBody}) => OfflineMaps(
    OamClient(baseUrl: 'https://maps.test', apiKey: 'secret'),
    folder,
    httpClient: MockClient.streaming((base, _) async {
      final request = base as http.Request;
      sent.add(request);
      final path = Uri.decodeComponent(request.url.path);
      http.StreamedResponse bytes(List<int> body, [int status = 200]) =>
          http.StreamedResponse(Stream.value(body), status);
      if (path.endsWith('/download')) return mapBody?.call(request) ?? bytes(map);
      if (path.endsWith('/search')) return bytes(search);
      if (path.contains('/fonts/')) return path.endsWith('0-255.pbf') ? bytes([1]) : bytes([], 404);
      if (path.contains('/sprites/')) return bytes([2]);
      return bytes(utf8.encode(jsonEncode(_style)));
    }),
  );

  test('gives a style that reads nothing from the network', () async {
    final steps = <double>[];
    final area = await maps().download(pack(), onProgress: steps.add);
    expect(steps.last, 1);
    final text = area.style();
    expect(text, isNot(contains('http')));
    expect(text, isNot(contains('secret')));
    final style = jsonDecode(text) as Map<String, dynamic>;
    expect((style['layers'] as List).map((layer) => (layer as Map)['id']), ['background', 'roads']);
    final source = (style['sources'] as Map)['basemap'] as Map;
    expect(source['url'], startsWith('pmtiles://file:///'));
    expect(source['url'], endsWith('/packs/bamako/map.pmtiles'));
    expect(source['maxzoom'], 14);
    expect(style['glyphs'], endsWith('/fonts/{fontstack}/{range}.pbf'));

    final fonts = '${folder.path}/openafricamaps/fonts/Noto Sans Medium';
    expect(File('$fonts/0-255.pbf').lengthSync(), 1);
    expect(File('$fonts/1536-1791.pbf').lengthSync(), 0);
    expect(() => area.style(OamMapTheme.black), throwsStateError);
  });

  test('finds what is installed, and shares the letters', () async {
    await maps().download(pack());
    expect(maps().installed().single.pack.name, 'Bamako');
    sent.clear();
    final newer = pack(createdAt: '2026-02-01T00:00:00.000Z');
    expect(maps().installed().single.isOlderThan(newer), isTrue);
    await maps().download(newer);
    expect(sent.where((request) => request.url.path.contains('fonts')), isEmpty);
    expect(maps().installed().single.isOlderThan(newer), isFalse);
    await maps().delete('bamako');
    expect(maps().installed(), isEmpty);
  });

  test('goes on after a cut', () async {
    Stream<List<int>> cut() async* {
      yield map.sublist(0, 20000);
      throw http.ClientException('cut');
    }

    await expectLater(
      maps(mapBody: (_) => http.StreamedResponse(cut(), 200)).download(pack()),
      throwsA(isA<http.ClientException>()),
    );
    expect(maps().installed(), isEmpty);

    String? range;
    await maps(
      mapBody: (request) {
        range = request.headers['Range'];
        return http.StreamedResponse(Stream.value(map.sublist(20000)), 206);
      },
    ).download(pack());
    expect(range, 'bytes=20000-');
    expect(maps().installed(), hasLength(1));
  });

  test('refuses a file that is not the one announced', () async {
    await maps().download(pack());
    await expectLater(
      maps(
        mapBody: (_) => http.StreamedResponse(Stream.value([1, 2, 3]), 200),
      ).download(pack(createdAt: '2026-02-01T00:00:00.000Z')),
      throwsA(isA<OfflineDownloadException>()),
    );
    // The version already there still works.
    final area = maps().installed().single;
    addTearDown(area.close);
    expect(area.search('gabriel'), hasLength(1));
  });

  test('stops when asked, and never shows the key in an error', () async {
    await expectLater(
      maps().download(pack(), abort: Future.value()),
      throwsA(isA<OfflineDownloadException>()),
    );
    try {
      await maps(mapBody: (_) => http.StreamedResponse(const Stream.empty(), 403)).download(pack());
      fail('should throw');
    } on OfflineDownloadException catch (error) {
      expect('$error', allOf(contains('403'), isNot(contains('secret'))));
    }
  });

  test('searches by name and around a point', () async {
    final area = await maps().download(pack());
    addTearDown(area.close);
    expect(area.search('HOPITAL gab', near: _bamako).single.name, 'Hôpital Gabriel Touré');
    expect(area.search('rue 14'), hasLength(1), reason: 'one line per street, not per piece');
    expect(area.search('" - '), isEmpty);
    expect(area.search('a"b'), isEmpty);
    expect(area.nearby(_bamako, category: 'pharmacie').map((place) => place.id), ['near', 'far']);
    expect(area.nearby(_bamako, category: 'pharmacie', radiusMeters: 500).single.distanceMeters, closeTo(111, 2));
    expect(area.suggest('gabriel', null).single.label, 'Hôpital Gabriel Touré, Commune III');
  });
}

const _style = {
  'version': 8,
  'glyphs': 'https://maps.test/static/maps/fonts/{fontstack}/{range}.pbf',
  'sprite': 'https://maps.test/static/maps/sprites/protomaps/light',
  'metadata': {'openafricamaps:theme': 'light'},
  'sources': {
    'basemap': {
      'type': 'vector',
      'tiles': ['https://maps.test/v1/maps/tiles/basemap/{z}/{x}/{y}.pbf?key=secret'],
      'maxzoom': 15,
    },
    'oam': {
      'type': 'vector',
      'tiles': ['https://maps.test/v1/maps/tiles/admin/{z}/{x}/{y}.pbf?key=secret'],
    },
  },
  'layers': [
    {'id': 'background', 'type': 'background'},
    {
      'id': 'roads',
      'type': 'symbol',
      'source': 'basemap',
      'layout': {
        'text-font': [
          'case',
          true,
          ['literal', ['Noto Sans Medium']],
          ['literal', ['Noto Sans Regular']],
        ],
      },
    },
    {'id': 'admin-area', 'type': 'line', 'source': 'oam'},
  ],
};

/// The tables written by `oam offline-pack`, with a few entries.
List<int> _searchDatabase(Directory folder) {
  final file = File('${folder.path}/source.sqlite');
  final database = sqlite3.open(file.path)
    ..execute('''
CREATE TABLE entries (
  id INTEGER PRIMARY KEY, kind TEXT, importance INTEGER, source_id TEXT,
  name TEXT, aliases TEXT, search_extra TEXT, category TEXT, osm_tag TEXT,
  area TEXT, country TEXT, address TEXT, phone TEXT, opening_hours TEXT,
  lat REAL, lng REAL);
CREATE VIRTUAL TABLE entries_fts USING fts5(name, aliases, search_extra,
  content='entries', content_rowid='id', tokenize="unicode61 remove_diacritics 2");
CREATE VIRTUAL TABLE entries_rtree USING rtree(id, min_lng, max_lng, min_lat, max_lat);
PRAGMA user_version = 1;''');
  final add = database.prepare(
    "INSERT INTO entries (kind, importance, source_id, name, category, area, country, lat, lng) VALUES (?, 1, ?, ?, ?, ?, 'ML', ?, ?)",
  );
  for (final (kind, id, name, category, lat) in [
    ('place', 'n1', 'Hôpital Gabriel Touré', 'hopital', 12.65),
    ('place', 'near', 'Pharmacie A', 'pharmacie', 12.6402),
    ('place', 'far', 'Pharmacie B', 'pharmacie', 12.6502),
    ('street', 'w1', 'Rue 14', 'residential', 12.64),
    ('street', 'w2', 'Rue 14', 'residential', 12.641),
  ]) {
    add.execute([kind, id, name, category, 'Commune III', lat, -8.0028]);
  }
  add.close();
  database
    ..execute("INSERT INTO entries_fts(entries_fts) VALUES('rebuild')")
    ..execute('INSERT INTO entries_rtree SELECT id, lng, lng, lat, lat FROM entries')
    ..close();
  final bytes = file.readAsBytesSync();
  file.deleteSync();
  return bytes;
}
