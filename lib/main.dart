import 'package:flutter/material.dart';
import 'package:openafricamaps_mobile/app.dart';
import 'package:openafricamaps_mobile/common/widgets/adaptive_platform.dart';
import 'package:openafricamaps_mobile/features/settings/controllers/settings_controller.dart';
import 'package:get/get.dart';
import 'package:get_storage/get_storage.dart';
import 'package:openafricamaps/openafricamaps.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await GetStorage.init();
  setupEdgeToEdge();
  // Sur le web, le moteur de carte vient de l'app elle-même (web/maplibre), pas d'un site tiers.
  OamMap.webEngineFolder('maplibre');
  // Les réglages (thème, vibrations) doivent exister AVANT le premier build de l'application.
  Get.put(SettingsController(), permanent: true);
  runApp(const App());
}
