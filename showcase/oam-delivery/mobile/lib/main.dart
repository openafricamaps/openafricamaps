import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:get_storage/get_storage.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:oam_delivery/app.dart';
import 'package:oam_delivery/services.dart';
import 'package:openafricamaps/openafricamaps.dart' show OamMap;

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  // Le moteur de carte du web vient de ce site, pas d'un CDN.
  OamMap.webEngineFolder('maplibre');
  // Sur le web, Flutter attend un geste pour décrire l'écran aux lecteurs d'écran.
  if (kIsWeb) SemanticsBinding.instance.ensureSemantics();
  await Future.wait([GetStorage.init(), GetStorage.init('cache'), initializeDateFormatting('fr')]);
  await startServices();
  runApp(const DeliveryApp());
}
