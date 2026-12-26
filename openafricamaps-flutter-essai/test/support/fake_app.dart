import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/data/repositories/maps_repository.dart';
import 'package:openafricamaps_mobile/data/services/location_service.dart';
import 'package:openafricamaps_mobile/data/services/offline_service.dart';
import 'package:openafricamaps_mobile/data/services/screen_service.dart';
import 'package:openafricamaps_mobile/data/services/voice_service.dart';
import 'package:openafricamaps_mobile/features/explore/models/spot.dart';
import 'package:openafricamaps_mobile/features/settings/controllers/settings_controller.dart';

import 'fake_map.dart';

const GeoPoint testDestination = GeoPoint(12.65, -7.98);

class FakeLocation extends LocationService {
  @override
  Future<Fix> current() async => throw const LocationFailure('Position refusée');
}

/// Une zone sur l'appareil quand [spots] est donné.
class FakeOffline extends GetxService implements OfflineService {
  FakeOffline([this.spots]) {
    if (spots != null) installed.add(testPack);
  }

  final List<Spot>? spots;

  @override
  bool get supported => true;
  @override
  final RxList<OfflinePack> installed = <OfflinePack>[].obs;
  @override
  final RxnString downloading = RxnString();
  @override
  final RxDouble progress = 0.0.obs;
  @override
  final RxBool active = false.obs;

  @override
  Future<void> ready() async {}
  @override
  void setActive(bool value) => active.value = value;
  @override
  Future<List<OfflinePack>> available() async => [testPack];
  @override
  Future<void> download(OfflinePack pack) async => installed.add(pack);
  @override
  Future<void> delete(OfflinePack pack) async => installed.clear();
  @override
  String? style(OamMapTheme theme) => null;
  @override
  List<Spot>? search(String text, {String? category, GeoPoint? near}) => spots;
}

final OfflinePack testPack = OfflinePack.fromJson({
  'id': 'bamako',
  'name': 'Grand Bamako',
  'bbox': [-8.12, 12.52, -7.88, 12.72],
  'maxzoom': 14,
  'sizeBytes': 3453786,
  'sha256': 'x',
  'createdAt': '2026-12-25T00:00:00.000Z',
  'search': {'sizeBytes': 2105344, 'sha256': 'y'},
});

class FakeScreen implements ScreenService {
  bool on = false;

  @override
  Future<void> stayOn(bool on) async => this.on = on;
}

class FakeVoice implements VoiceService {
  final List<String> said = [];

  @override
  Future<void> say(String text) async => said.add(text);

  @override
  Future<void> stop() async {}
}

/// Réponses enregistrées du vrai service (test/fixtures). [refuse] : chemins qui répondent « aucun trajet ».
/// [replace] : réponse donnée à la place de celle enregistrée.
OamClient fakeClient({Set<String> refuse = const {}, Map<String, String> replace = const {}}) => OamClient(
  baseUrl: 'https://maps.test',
  httpClient: MockClient((request) async {
    final path = request.url.pathSegments.last;
    if (refuse.contains(path)) {
      return http.Response('{"error":{"code":"NO_ROUTE_FOUND","message":"No route"}}', 404);
    }
    if (replace[path] case final body?) return http.Response(body, 200);
    final file = File('test/fixtures/$path.json');
    return http.Response.bytes(file.readAsBytesSync(), 200);
  }),
);

/// Remplace le téléphone (stockage, carte native) et le service ; à appeler au début de chaque test.
FakeVoice installFakes({OamClient? client, FakeOffline? offline, FakeMap? map}) {
  final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
  if (map == null) FakeMap.install();
  messenger.setMockMethodCallHandler(
    const MethodChannel('plugins.flutter.io/path_provider'),
    (_) async => Directory.systemTemp.path,
  );
  Get.reset();
  final voice = FakeVoice();
  Get.put(SettingsController());
  Get.put(MapsRepository(client ?? fakeClient()));
  Get.put<OfflineService>(offline ?? FakeOffline());
  Get.put<LocationService>(FakeLocation());
  Get.put<VoiceService>(voice);
  Get.put<ScreenService>(FakeScreen());
  return voice;
}

Widget testApp(ThemeData theme, Widget home) =>
    GetMaterialApp(debugShowCheckedModeBanner: false, theme: theme, home: home);
