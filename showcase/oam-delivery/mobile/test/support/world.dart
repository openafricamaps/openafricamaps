import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:get_storage/get_storage.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/gps.dart';
import 'package:oam_delivery/data/services/live.dart';
import 'package:oam_delivery/data/services/session.dart';
import 'package:oam_delivery/data/services/voice.dart';
import 'package:oam_delivery/services.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:openafricamaps/openafricamaps.dart' show GeoPoint, OamClient;

/// Un coffre en mémoire.
class MemoryStore implements SessionStore {
  KeptSession? kept;
  @override
  Future<KeptSession?> read() async => kept;
  @override
  Future<void> write(KeptSession session) async => kept = session;
  @override
  Future<void> clear() async => kept = null;
}

/// Le direct, sans prise réseau : le test annonce ce qu'il veut.
class FakeLive extends Live {
  final _said = StreamController<LiveEvent>.broadcast();
  final sent = <Json>[];
  bool takes = false;

  @override
  Stream<LiveEvent> get events => _said.stream;
  @override
  Future<void> open() async {}
  @override
  void close() {}
  @override
  Future<bool> sendPositions(Json batch) async {
    if (takes) sent.add(batch);
    return takes;
  }

  void announce(LiveEvent event) => _said.add(event);
}

/// Une voix qui n'a pas de son : elle retient ses phrases.
class SilentVoice extends Voice {
  final said = <String>[];
  @override
  Future<void> say(String text) async {
    if (on.value) said.add(text);
  }

  @override
  Future<void> hush() async {}
}

/// Un GPS que le test déplace.
class FakeGps extends Gps {
  final moves = StreamController<Fix>.broadcast();
  @override
  Future<void> allow() async {}
  @override
  Future<void> allowNotice() async {}
  @override
  Future<GeoPoint> here() async => const GeoPoint(12.63, -8.0);
  @override
  Stream<Fix> watch() => moves.stream;
}

/// L'API jouée : chaque chemin rend ce qu'on lui a donné.
class FakeApi {
  final answers = <String, FutureOr<Object?> Function(Json? body)>{};
  final asked = <({String route, Json? body, String? token})>[];
  bool offline = false;

  void on(String route, Object? answer) =>
      answers[route] = answer is FutureOr<Object?> Function(Json?) ? answer : (_) => answer;

  int times(String route) => asked.where((one) => one.route == route).length;
  Json? lastBody(String route) => asked.lastWhere((one) => one.route == route).body;

  late final http.Client client = MockClient((request) async {
    final route = '${request.method} ${request.url.path}';
    final body = request.body.isEmpty ? null : jsonDecode(request.body) as Json;
    asked.add((route: route, body: body, token: request.headers['authorization']));
    if (offline) throw http.ClientException('hors ligne');
    final answer = answers[route];
    if (answer == null) return _json(404, {'code': 'NOT_FOUND', 'message': 'Rien pour $route'});
    final value = await answer(body);
    return value is Refusal
        ? _json(value.status, {'code': value.code, 'message': value.message, 'field': value.field})
        : _json(200, value);
  });

  static http.Response _json(int status, Object? value) =>
      http.Response.bytes(utf8.encode(jsonEncode(value)), status);
}

class Refusal {
  const Refusal(this.status, this.code, this.message, [this.field]);
  final int status;
  final String code, message;
  final String? field;
}

class World {
  World._(this.api, this.live, this.voice, this.gps, this.store);
  final FakeApi api;
  final FakeLive live;
  final SilentVoice voice;
  final FakeGps gps;
  final MemoryStore store;
}

Directory? _folder;

/// Le stockage du téléphone, dans un dossier jetable.
Future<void> openStorage() async {
  TestWidgetsFlutterBinding.ensureInitialized();
  // Sous build/, ignoré par git et vidé par `flutter clean` : rien ne s'accumule dans le système.
  _folder ??= (Directory('build')..createSync(recursive: true)).createTempSync('essai-');
  TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
    const MethodChannel('plugins.flutter.io/path_provider'),
    (_) async => _folder!.path,
  );
  for (final box in ['GetStorage', 'cache']) {
    await GetStorage.init(box);
    await GetStorage(box).erase();
  }
  await initializeDateFormatting('fr');
  Haptics.enabled = false;
}

Json session(Json user, {String access = 'jeton', int minutes = 15}) => {
  'accessToken': access,
  'refreshToken': 'renouveler-$access',
  'accessExpiresAt': DateTime.now().add(Duration(minutes: minutes)).millisecondsSinceEpoch,
  'user': user,
};

const client = {'id': 'c1', 'role': 'client', 'name': 'Awa Traoré', 'phone': '+22320000002', 'demo': true};
const courier = {
  'id': 'l1',
  'role': 'courier',
  'name': 'Bakary Traoré',
  'phone': '+22320000003',
  'demo': true,
};

/// Démarre les services de l'application sur une API jouée.
Future<World> openWorld({Json? user, FakeApi? api}) async {
  final world = World._(api ?? FakeApi(), FakeLive(), SilentVoice(), FakeGps(), MemoryStore());
  if (user != null) {
    world.store.kept = (user: Me.fromJson(user), tokens: Tokens.fromJson(session(user)));
  }
  await startServices(
    client: world.api.client,
    store: world.store,
    live: world.live,
    voice: world.voice,
    gps: world.gps,
    oam: OamClient(baseUrl: 'http://cartes.test/v1', httpClient: world.api.client),
  );
  return world;
}

void closeWorld() {
  // Avec `onClose` : les minuteries d'un test ne sonnent pas dans le suivant.
  Get
    ..deleteAll(force: true)
    ..reset();
  WidgetsBinding.instance.focusManager.primaryFocus?.unfocus();
}
