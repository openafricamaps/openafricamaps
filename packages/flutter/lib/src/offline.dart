import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:http/http.dart' as http;
import 'package:sqlite3/sqlite3.dart';

import 'client.dart';
import 'geometry.dart';
import 'map.dart';
import 'models.dart';
import 'widgets.dart';

/// A download that did not finish. What was received is kept: calling
/// `download()` again goes on from there.
class OfflineDownloadException implements Exception {
  const OfflineDownloadException(this.message);

  final String message;

  @override
  String toString() => 'OfflineDownloadException: $message';
}

/// Downloads offline packs and finds the ones already on the device.
///
/// ```dart
/// final maps = OfflineMaps(oam, await getApplicationDocumentsDirectory());
/// final pack = (await oam.offlinePacks()).data.first;
/// final area = await maps.download(pack, lang: 'fr', onProgress: show);
/// OamMap(client: oam, center: area.pack.bounds.center, style: area.style());
/// area.search('pharmacie', near: position);
/// ```
class OfflineMaps {
  /// Everything goes to `openafricamaps/` in [directory].
  OfflineMaps(this.client, Directory directory, {http.Client? httpClient})
    : _root = '${directory.path}/openafricamaps',
      _http = httpClient ?? http.Client();

  final OamClient client;
  final String _root;
  final http.Client _http;
  final Set<String> _running = {};

  String get _fonts => '$_root/fonts';
  String _folder(String id) => '$_root/packs/$id';

  /// Downloads [pack], or replaces the version on the device. The previous
  /// version keeps working until the new one is complete.
  ///
  /// The first download also brings the letters of the map, about 3 MB, which
  /// the other packs share. [lang] is the language of the names on the map.
  Future<OfflineArea> download(
    OfflinePack pack, {
    List<OamMapTheme> themes = const [OamMapTheme.light, OamMapTheme.dark],
    String? lang,

    /// From 0 to 1.
    void Function(double done)? onProgress,

    /// Complete it to stop.
    Future<void>? abort,
  }) async {
    if (!_running.add(pack.id)) {
      throw StateError('"${pack.id}" is already being downloaded.');
    }
    var aborted = false;
    unawaited(abort?.then((_) => aborted = true));
    void check() {
      if (aborted) throw const OfflineDownloadException('Stopped.');
    }

    try {
      final work = Directory('$_root/downloads/${pack.id}');
      await work.create(recursive: true);
      final total = pack.sizeBytes + (pack.searchSizeBytes ?? 0);
      void progress(int bytes) {
        check();
        onProgress?.call(min(1, bytes / total));
      }

      final map = await _file(
        client.offlinePackDownloadUrl(pack.id),
        '${work.path}/${pack.sha256}.pmtiles',
        sha: pack.sha256,
        onBytes: progress,
      );
      final searchSha = pack.searchSha256;
      final search = searchSha == null
          ? null
          : await _file(
              client.offlinePackSearchUrl(pack.id),
              '${work.path}/$searchSha.sqlite',
              sha: searchSha,
              onBytes: (bytes) => progress(pack.sizeBytes + bytes),
            );

      final ready = Directory('${work.path}/ready');
      if (ready.existsSync()) await ready.delete(recursive: true);
      await ready.create();
      for (final theme in themes) {
        check();
        await _style(theme, lang, ready.path);
      }
      check();
      await map.rename('${ready.path}/map.pmtiles');
      await search?.rename('${ready.path}/search.sqlite');
      await File(
        '${ready.path}/pack.json',
      ).writeAsString(jsonEncode(_packToJson(pack)));

      final target = Directory(_folder(pack.id));
      if (target.existsSync()) await target.delete(recursive: true);
      await target.parent.create(recursive: true);
      await ready.rename(target.path);
      await work.delete(recursive: true);
      return OfflineArea._(pack, target.path, _fonts);
    } finally {
      _running.remove(pack.id);
    }
  }

  /// Areas ready to use on this device.
  List<OfflineArea> installed() {
    final folder = Directory('$_root/packs');
    if (!folder.existsSync()) return const [];
    return [
      for (final entry in folder.listSync().whereType<Directory>())
        if (File('${entry.path}/pack.json') case final file
            when file.existsSync())
          OfflineArea._(
            OfflinePack.fromJson(jsonDecode(file.readAsStringSync()) as Json),
            entry.path,
            _fonts,
          ),
    ];
  }

  /// Close the area first if it was searched.
  Future<void> delete(String id) async {
    for (final path in [_folder(id), '$_root/downloads/$id']) {
      final folder = Directory(path);
      if (folder.existsSync()) await folder.delete(recursive: true);
    }
  }

  /// Goes on from what an earlier attempt left, then checks the fingerprint.
  Future<File> _file(
    String url,
    String path, {
    required String sha,
    required void Function(int bytes) onBytes,
  }) async {
    final file = File(path);
    for (var attempt = 0; attempt < 2; attempt++) {
      var received = file.existsSync() ? await file.length() : 0;
      final request = http.Request('GET', Uri.parse(url));
      if (received > 0) request.headers['Range'] = 'bytes=$received-';
      final response = await _http.send(request).timeout(client.timeout);
      final complete =
          response.statusCode == HttpStatus.requestedRangeNotSatisfiable;
      if (complete) {
        await response.stream.drain<void>();
      } else {
        _expectOk(response, url);
        if (response.statusCode != HttpStatus.partialContent) received = 0;
        final sink = file.openWrite(
          mode: received > 0 ? FileMode.append : FileMode.write,
        );
        try {
          await for (final chunk in response.stream.timeout(client.timeout)) {
            sink.add(chunk);
            received += chunk.length;
            onBytes(received);
          }
        } finally {
          await sink.close();
        }
      }
      if ('${await sha256.bind(file.openRead()).first}' == sha) return file;
      // Damaged, or the pack was rebuilt meanwhile: once more from the start.
      await file.delete();
    }
    throw const OfflineDownloadException(
      'The file received is not the one announced. Read the list of packs again.',
    );
  }

  Future<void> _style(OamMapTheme theme, String? lang, String folder) async {
    final body = await _bytes(client.styleUrl(theme.name, lang));
    final style = jsonDecode(utf8.decode(body)) as Json;
    await File('$folder/style-${theme.name}.json').writeAsBytes(body);
    final sprite = style['sprite'] as String?;
    if (sprite != null) {
      for (final end in ['.json', '.png', '@2x.json', '@2x.png']) {
        await File(
          '$folder/sprite-${theme.name}$end',
        ).writeAsBytes(await _bytes('$sprite$end'));
      }
    }
    await _letters(style['glyphs'] as String, _fontsOf(style['layers']));
  }

  /// The map engine leaves out every name of a tile when it cannot read one of
  /// these files, so a range the server does not have becomes an empty file.
  Future<void> _letters(String template, Set<String> fonts) async {
    final missing = [
      for (final font in fonts)
        for (final range in _ranges)
          if (!File('$_fonts/$font/$range.pbf').existsSync()) (font, range),
    ];
    for (final (font, _) in missing) {
      await Directory('$_fonts/$font').create(recursive: true);
    }
    const together = 6;
    for (var i = 0; i < missing.length; i += together) {
      await Future.wait([
        for (final (font, range) in missing.skip(i).take(together))
          _bytes(
            template
                .replaceAll('{fontstack}', Uri.encodeComponent(font))
                .replaceAll('{range}', range),
            orEmpty: true,
          ).then((bytes) async {
            // Renamed once complete: a cut must not leave half a file.
            final file = File('$_fonts/$font/$range.pbf.part');
            await file.writeAsBytes(bytes);
            await file.rename('$_fonts/$font/$range.pbf');
          }),
      ]);
    }
  }

  Future<List<int>> _bytes(String url, {bool orEmpty = false}) async {
    final response = await _http.get(Uri.parse(url)).timeout(client.timeout);
    if (orEmpty && response.statusCode == HttpStatus.notFound) return const [];
    _expectOk(response, url);
    return response.bodyBytes;
  }
}

/// An area on the device: its map, and the search of its localities, streets
/// and places. Routes are not included.
class OfflineArea {
  OfflineArea._(this.pack, this._path, this._fonts);

  final OfflinePack pack;
  final String _path;
  final String _fonts;
  Database? _database;

  /// Whether [remote], from `offlinePacks()`, is newer than this one.
  bool isOlderThan(OfflinePack remote) =>
      remote.createdAt.isAfter(pack.createdAt);

  bool contains(GeoPoint point) =>
      point.longitude >= pack.bounds.west &&
      point.longitude <= pack.bounds.east &&
      point.latitude >= pack.bounds.south &&
      point.latitude <= pack.bounds.north;

  /// For `OamMap.style`. The theme must be one of those downloaded.
  String style([OamMapTheme theme = OamMapTheme.light]) {
    final file = File('$_path/style-${theme.name}.json');
    if (!file.existsSync()) {
      throw StateError('The theme "${theme.name}" was not downloaded.');
    }
    final style = jsonDecode(file.readAsStringSync()) as Json;
    final sources = style['sources'] as Json;
    // The pack holds the basemap; the administrative boundaries stay online.
    final basemap = {...sources['basemap'] as Json}..remove('tiles');
    return jsonEncode({
      ...style,
      // Built here rather than at download: the folder of an app moves when
      // iOS updates it.
      'glyphs': '${Uri.directory(_fonts)}{fontstack}/{range}.pbf',
      if (style['sprite'] != null)
        'sprite': '${Uri.file('$_path/sprite-${theme.name}')}',
      'sources': {
        'basemap': {
          ...basemap,
          'url': 'pmtiles://${Uri.file('$_path/map.pmtiles')}',
          'maxzoom': pack.maxZoom,
        },
      },
      'layers': [
        for (final layer in style['layers'] as List<dynamic>)
          if ((layer as Json)['source'] case null || 'basemap') layer,
      ],
    });
  }

  /// Localities, streets and places by name. Accents do not matter and the last
  /// word may be unfinished. [near] puts the closest first among equals and
  /// fills [OfflineResult.distanceMeters].
  List<OfflineResult> search(String text, {GeoPoint? near, int limit = 20}) {
    final words = text
        .split(RegExp(r'\s+'))
        .where((word) => RegExp(r'[\p{L}\p{N}]', unicode: true).hasMatch(word))
        .map((word) => '"${word.replaceAll('"', '""')}"');
    if (words.isEmpty) return const [];
    final from = near ?? pack.bounds.center;
    final rows = _open().select(
      '''
WITH hits AS MATERIALIZED (
  SELECT e.*, f.rank * e.importance AS score,
         (e.lat - ?1) * (e.lat - ?1)
       + (e.lng - ?2) * ?3 * (e.lng - ?2) * ?3 AS d2
    FROM entries_fts AS f
    JOIN entries AS e ON e.id = f.rowid
   WHERE entries_fts MATCH ?4
   ORDER BY score
   LIMIT 200
)
SELECT *, min(d2)
  FROM hits
 GROUP BY CASE kind WHEN 'street' THEN name ELSE id END
 ORDER BY score, d2
 LIMIT ?5''',
      [
        from.latitude,
        from.longitude,
        cos(from.latitude * pi / 180),
        '${words.join(' ')}*',
        limit,
      ],
    );
    return [for (final row in rows) OfflineResult._(row, near)];
  }

  /// Places around [point], closest first. [category] is a slug of
  /// `OamClient.categories()`, e.g. `pharmacie`.
  List<OfflineResult> nearby(
    GeoPoint point, {
    String? category,
    int radiusMeters = 2000,
    int limit = 20,
  }) {
    final cosine = cos(point.latitude * pi / 180);
    final dLat = radiusMeters / 111195;
    final dLng = dLat / cosine;
    final rows = _open().select(
      '''
SELECT e.*, (e.lat - ?1) * (e.lat - ?1)
          + (e.lng - ?2) * ?3 * (e.lng - ?2) * ?3 AS d2
  FROM entries_rtree AS r
  JOIN entries AS e ON e.id = r.id
 WHERE r.max_lng >= ?2 - ?5 AND r.min_lng <= ?2 + ?5
   AND r.max_lat >= ?1 - ?4 AND r.min_lat <= ?1 + ?4
   AND e.kind = 'place' AND (?6 IS NULL OR e.category = ?6)
   AND d2 <= ?4 * ?4
 ORDER BY d2
 LIMIT ?7''',
      [point.latitude, point.longitude, cosine, dLat, dLng, category, limit],
    );
    return [for (final row in rows) OfflineResult._(row, point)];
  }

  /// For `OamSearchField.fallback`.
  List<OamSuggestion> suggest(String text, GeoPoint? near) => [
    for (final result in search(text, near: near, limit: 8))
      OamSuggestion(
        id: result.id,
        name: result.name,
        detail: result.area,
        point: result.point,
      ),
  ];

  /// Frees the search database; the next search opens it again.
  void close() {
    _database?.close();
    _database = null;
  }

  Database _open() {
    if (_database case final open?) return open;
    final file = File('$_path/search.sqlite');
    if (!file.existsSync()) {
      throw StateError('The pack "${pack.id}" has no search database.');
    }
    final database = sqlite3.open(file.path, mode: OpenMode.readOnly);
    if (database.userVersion != 1) {
      database.close();
      throw UnsupportedError('This pack needs a newer version of the SDK.');
    }
    return _database = database;
  }
}

/// A locality, a street or a place of an offline pack.
class OfflineResult {
  OfflineResult._(Row row, GeoPoint? from)
    : id = row['source_id'] as String,
      kind = row['kind'] as String,
      name = row['name'] as String,
      category = row['category'] as String?,
      area = row['area'] as String?,
      countryCode = row['country'] as String,
      address = row['address'] as String?,
      phone = row['phone'] as String?,
      openingHours = row['opening_hours'] as String?,
      point = GeoPoint(row['lat'] as double, row['lng'] as double),
      distanceMeters = from == null
          ? null
          : _metersBetween(
              from,
              GeoPoint(row['lat'] as double, row['lng'] as double),
            );

  /// Same id as in the API.
  final String id;

  /// `locality`, `street` or `place`.
  final String kind;
  final String name;

  /// Kind of locality, class of street or category of place.
  final String? category;

  /// Neighbourhood or administrative area.
  final String? area;
  final String countryCode;
  final String? address;
  final String? phone;

  /// Raw OpenStreetMap `opening_hours` value.
  final String? openingHours;
  final GeoPoint point;

  /// Null without a position to measure from.
  final double? distanceMeters;
}

// `distanceMeters` is also the name of a field above.
const _metersBetween = distanceMeters;

void _expectOk(http.BaseResponse response, String url) {
  if (response.statusCode >= 200 && response.statusCode < 300) return;
  // Without the query, which holds the API key.
  throw OfflineDownloadException(
    'HTTP ${response.statusCode} for ${Uri.parse(url).path}',
  );
}

/// Font names used by the layers of a style; `text-font` may be an expression.
Set<String> _fontsOf(Object? layers) {
  final fonts = <String>{};
  void read(Object? value) {
    if (value is String && value.startsWith('Noto Sans')) fonts.add(value);
    if (value is List) value.forEach(read);
  }

  for (final layer in layers as List<dynamic>) {
    read(((layer as Json)['layout'] as Json?)?['text-font']);
  }
  return fonts;
}

Json _packToJson(OfflinePack pack) => {
  'id': pack.id,
  'name': pack.name,
  'countryCode': pack.countryCode,
  'bbox': [
    pack.bounds.west,
    pack.bounds.south,
    pack.bounds.east,
    pack.bounds.north,
  ],
  'maxzoom': pack.maxZoom,
  'sizeBytes': pack.sizeBytes,
  'sha256': pack.sha256,
  'createdAt': pack.createdAt.toIso8601String(),
  if (pack.searchSha256 != null)
    'search': {'sizeBytes': pack.searchSizeBytes, 'sha256': pack.searchSha256},
};

/// Blocks of 256 letters of the scripts written in Africa, as served in
/// `assets/maps/fonts`: Latin, Arabic, Ethiopic, N'Ko, Vai, Tifinagh…
const _ranges = [
  '0-255',
  '256-511',
  '512-767',
  '768-1023',
  '1536-1791',
  '1792-2047',
  '2048-2303',
  '4608-4863',
  '4864-5119',
  '7680-7935',
  '8192-8447',
  '8448-8703',
  '11264-11519',
  '11520-11775',
  '42240-42495',
  '42496-42751',
  '42752-43007',
  '43776-44031',
  '64256-64511',
  '64512-64767',
  '64768-65023',
  '65024-65279',
];
