// mobile-designer · screen_matrix_test.dart
// Matrice de captures « voir l'écran avant de le livrer » (skill mobile-designer). Voir references/verification-visuelle.md.
//
//   1. Copier ce fichier dans test/ de l'app et adapter la section « À ADAPTER ».
//   2. Générer :      flutter test --update-goldens test/screen_matrix_test.dart
//   3. Ouvrir les PNG dans test/goldens/<écran>/ et les regarder (c'est le but).
//   4. Ensuite :      flutter test test/screen_matrix_test.dart   → compare et signale toute régression visuelle.
//
// Un débordement (RenderFlex overflowed) ou toute autre exception fait échouer le test : c'est voulu.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:get/get.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/features/explore/controllers/explore_controller.dart';
import 'package:openafricamaps_mobile/features/explore/models/spot.dart';
import 'package:openafricamaps_mobile/features/explore/screens/explore_screen.dart';
import 'package:openafricamaps_mobile/features/navigation/controllers/navigation_controller.dart';
import 'package:openafricamaps_mobile/features/navigation/models/trip.dart';
import 'package:openafricamaps_mobile/features/navigation/screens/navigation_screen.dart';
import 'package:openafricamaps_mobile/features/settings/screens/settings_screen.dart';
// Les VRAIS thèmes de l'app : `appThemes()` renvoie {'clair', 'sombre', 'black'}.
import 'package:openafricamaps_mobile/utils/theme/app_themes.dart';

import 'support/fake_app.dart';

// La carte elle-même est dessinée par Android, iOS ou le navigateur : ici elle reste vide.
const _spot = Spot(
  id: '1',
  title: 'Pharmacie du Marché de Badalabougou',
  subtitle: 'Pharmacies · Badalabougou',
  point: testDestination,
);

Widget _explore(void Function(ExploreController) prepare) {
  installFakes();
  prepare(Get.put(ExploreController(Get.find(), Get.find(), Get.find())));
  return const ExploreScreen();
}

final screens = <String, Widget Function()>{
  'carte': () => _explore((_) {}),
  'resultats': () => _explore((c) => c.pickCategory('pharmacie')),
  'lieu': () => _explore((c) => c.select(_spot)),
  'trajet': () => _explore((c) {
    c.select(_spot);
    c.openTrip();
  }),
  'guidage': () {
    installFakes();
    Get.put(
      NavigationController(
        Get.find(),
        Get.find(),
        Get.find(),
Get.find(),
        const Trip(
          origin: ExploreController.start,
          destination: testDestination,
          destinationName: 'Pharmacie du Marché',
          mode: TransportMode.driving,
          simulated: true,
        ),
        simulatedStart: DateTime(2026, 1, 1, 9),
      ),
    );
    return const NavigationScreen();
  },
  'reglages': () {
    installFakes();
    return const SettingsScreen();
  },
};

/// Les trois thèmes RÉELS de l'app (ceux de `MaterialApp`) : aucune couleur, aucune teinte de démonstration dans ce fichier.
/// `appThemes()` est défini dans le projet : tokens du skill (`buildThemes(AppPalette.fromAccent(brandAccent), appVariant)`)
/// ou thèmes déjà existants de l'app (`{'clair': lightTheme, 'sombre': darkTheme, 'black': blackTheme}`).
final themes = appThemes();
// ─────────────────────────────────────────────────────────────────────────────

/// Tailles en dp (largeur × hauteur). Ajoute 'pliable-ouvert': Size(841, 701) si l'app cible les pliables.
const devices = <String, Size>{
  'tel-petit': Size(360, 640),
  'tel': Size(390, 844),
  'tel-paysage': Size(844, 390),
  'tablette': Size(820, 1180),
  'tablette-paysage': Size(1180, 820),
};

const textScales = <double>[1.0, 1.6]; // 1.6 = texte système très agrandi
const pixelRatio = 2.0;

/// Les tests n'ont pas de vraies polices : sans ceci, texte ET icônes s'affichent en rectangles.
/// 1) toutes les polices déclarées par l'app et ses packages (Iconsax, police de marque…) via FontManifest ;
/// 2) Roboto (police par défaut de Material) depuis le SDK Flutter.
Future<void> _loadFonts() async {
  final manifest = json.decode(await rootBundle.loadString('FontManifest.json')) as List<dynamic>;
  for (final entry in manifest) {
    final loader = FontLoader(entry['family'] as String);
    for (final font in entry['fonts'] as List<dynamic>) {
      loader.addFont(rootBundle.load(font['asset'] as String));
    }
    await loader.load();
  }
  final root = Platform.environment['FLUTTER_ROOT'];
  if (root != null) {
    final loader = FontLoader('Roboto');
    for (final f in ['Roboto-Regular.ttf', 'Roboto-Medium.ttf', 'Roboto-Bold.ttf']) {
      final file = File('$root/bin/cache/artifacts/material_fonts/$f');
      if (file.existsSync()) loader.addFont(Future.value(ByteData.sublistView(file.readAsBytesSync())));
    }
    await loader.load();
  }
}
Future<void> _pump(WidgetTester t, Widget screen, ThemeData theme, Size size, double scale, {double keyboard = 0}) async {
  t.view
    ..devicePixelRatio = pixelRatio
    ..physicalSize = size * pixelRatio
    ..viewInsets = FakeViewPadding(bottom: keyboard * pixelRatio);
  addTearDown(t.view.reset);
  await t.pumpWidget(GetMaterialApp(
    debugShowCheckedModeBanner: false,
    theme: theme,
    builder: (context, child) => MediaQuery(data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(scale)), child: child!),
    home: screen,
  ));
  // Les réponses du faux service arrivent hors du temps simulé.
  await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 20)));
  await t.pump();
  await t.pump(const Duration(milliseconds: 800)); // laisse finir les animations d'entrée
}

/// Ferme l'écran : arrête les minuteries de l'app (guidage, recherche).
Future<void> _close(WidgetTester t) async {
  await t.pumpWidget(const SizedBox());
  await Get.deleteAll(force: true);
  await t.pump(const Duration(seconds: 2));
}

void main() {
  setUpAll(_loadFonts);

  for (final MapEntry(key: screen, value: build) in screens.entries) {
    for (final MapEntry(key: themeName, value: theme) in themes.entries) {
      for (final MapEntry(key: deviceName, value: size) in devices.entries) {
        for (final scale in textScales) {
          if (scale > 1 && !deviceName.startsWith('tel')) continue; // texte agrandi : seulement là où la place manque
          testWidgets('$screen · $themeName · $deviceName · x$scale', (t) async {
            await _pump(t, build(), theme, size, scale);
            expect(t.takeException(), isNull, reason: 'exception ou débordement (overflow) sur cet écran');
            await expectLater(find.byType(MaterialApp), matchesGoldenFile('goldens/$screen/$themeName-$deviceName-x$scale.png'));
            await _close(t);
          });
        }
      }
    }

    // Clavier ouvert (formulaires) : le bouton principal et le champ actif restent-ils visibles ?
    testWidgets('$screen · clavier ouvert', (t) async {
      await _pump(t, build(), themes['sombre']!, devices['tel']!, 1.0, keyboard: 300);
      expect(t.takeException(), isNull);
      await expectLater(find.byType(MaterialApp), matchesGoldenFile('goldens/$screen/clavier-tel-sombre.png'));
      await _close(t);
    });

    // Plateforme iOS : mêmes thèmes, mais composants et comportements natifs d'iOS (la plateforme de test par défaut est Android).
    testWidgets('$screen · iOS', (t) async {
      await _pump(t, build(), themes['clair']!.copyWith(platform: TargetPlatform.iOS), devices['tel']!, 1.0);
      expect(t.takeException(), isNull);
      await expectLater(find.byType(MaterialApp), matchesGoldenFile('goldens/$screen/ios-tel-clair.png'));
      await _close(t);
    });
  }
}
