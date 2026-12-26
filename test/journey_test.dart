import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/data/services/offline_service.dart';
import 'package:openafricamaps_mobile/data/services/screen_service.dart';
import 'package:openafricamaps_mobile/features/explore/controllers/explore_controller.dart';
import 'package:openafricamaps_mobile/features/explore/screens/explore_screen.dart';
import 'package:openafricamaps_mobile/features/explore/models/spot.dart';
import 'package:openafricamaps_mobile/features/navigation/controllers/navigation_controller.dart';
import 'package:openafricamaps_mobile/features/navigation/models/trip.dart';
import 'package:openafricamaps_mobile/features/navigation/screens/navigation_screen.dart';
import 'package:openafricamaps_mobile/features/offline/screens/offline_screen.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:openafricamaps_mobile/utils/theme/app_themes.dart';

import 'support/fake_app.dart';
import 'support/fake_map.dart';

void main() {
  Future<void> settle(WidgetTester t) async {
    await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 20)));
    await t.pump();
    await t.pump(const Duration(milliseconds: 700));
  }

  ExploreController explore() => Get.put(ExploreController(Get.find(), Get.find(), Get.find()));

  Future<void> close(WidgetTester t) async {
    await t.pumpWidget(const SizedBox());
    await Get.deleteAll(force: true);
    await t.pump(const Duration(seconds: 5));
  }

  testWidgets('chercher, ouvrir un lieu, voir le trajet, puis revenir', (t) async {
    installFakes();
    final controller = explore();
    await t.pumpWidget(testApp(appThemes()['clair']!, const ExploreScreen()));

    await t.enterText(find.byType(TextField), 'badala');
    await t.pump(const Duration(milliseconds: 350));
    await settle(t);
    expect(controller.results, isNotEmpty);

    await t.tap(find.byType(ListTile).first);
    await settle(t);
    expect(controller.panel.value, ExplorePanel.spot);

    await t.tap(find.text(AppTexts.goThere));
    await settle(t);
    expect(controller.routes, hasLength(2));
    expect(find.text(AppTexts.motorcycle), findsOneWidget);
    expect(find.text(AppTexts.truck), findsNothing, reason: 'le service ne calcule que voiture et moto');

    controller.back();
    expect(controller.panel.value, ExplorePanel.spot);
    controller.back();
    expect(controller.panel.value, ExplorePanel.results);
    controller.back();
    expect(controller.panel.value, ExplorePanel.none);
    await close(t);
  });

  testWidgets('dit clairement quand aucun trajet n\'existe', (t) async {
    installFakes(client: fakeClient(refuse: {'directions'}));
    final controller = explore();
    await t.pumpWidget(testApp(appThemes()['clair']!, const ExploreScreen()));
    await controller.describe(testDestination).timeout(const Duration(seconds: 1), onTimeout: () {});
    await settle(t);
    controller.openTrip();
    await settle(t);
    expect(find.text(AppTexts.errorNoRoute), findsOneWidget);
    expect(find.text(AppTexts.retry), findsOneWidget);
    await close(t);
  });

  testWidgets('un homonyme lointain ne fait pas reculer la carte', (t) async {
    String place(String id, double lat, double lon) =>
        '{"id":"$id","name":"Badala $id","location":{"latitude":$lat,"longitude":$lon},"tags":{}}';
    final map = FakeMap.install();
    installFakes(
      map: map,
      client: fakeClient(
        replace: {
          'search':
              '{"data":{"places":[${place('un', 12.62, -7.99)},${place('deux', 12.63, -8.00)},${place('loin', 11.3, -5.6)}],"addresses":[]},"meta":{},"attribution":[]}',
        },
      ),
    );
    final controller = explore();
    await t.pumpWidget(testApp(appThemes()['clair']!, const ExploreScreen()));
    await t.pump();
    await map.loadStyle();
    await t.pump();
    await t.enterText(find.byType(TextField), 'badala');
    await t.pump(const Duration(milliseconds: 350));
    await settle(t);
    expect(controller.results, hasLength(3), reason: 'il reste dans la liste');
    expect(map.lastCamera.toString(), allOf(contains('12.62'), contains('12.63'), isNot(contains('11.3'))));
    await close(t);
  });

  testWidgets('la simulation parle, avance et arrive', (t) async {
    final voice = installFakes();
    final controller = Get.put(
      NavigationController(
        Get.find(),
        Get.find(),
        Get.find(),
        Get.find(),
        const Trip(
          origin: ExploreController.start,
          destination: testDestination,
          destinationName: 'Pharmacie',
          mode: TransportMode.driving,
          simulated: true,
        ),
      ),
    );
    await t.pumpWidget(testApp(appThemes()['clair']!, const NavigationScreen()));
    await settle(t);
    final total = controller.state.value.remainingDistanceMeters;
    expect(total, greaterThan(3000));
    final screen = Get.find<ScreenService>() as FakeScreen;
    expect(screen.on, isTrue, reason: 'l\'écran reste allumé en roulant');

    for (var i = 0; i < 400 && !controller.arrived; i++) {
      await t.pump(const Duration(milliseconds: 500));
    }
    expect(controller.arrived, isTrue);
    expect(find.text(AppTexts.arrived), findsOneWidget);
    expect(voice.said.length, greaterThan(3));
    expect(screen.on, isFalse);
    await close(t);
  });

  testWidgets('une position refusée s\'affiche au lieu d\'un guidage bloqué', (t) async {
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
          destinationName: 'Pharmacie',
          mode: TransportMode.driving,
          simulated: false,
        ),
      ),
    );
    await t.pumpWidget(testApp(appThemes()['clair']!, const NavigationScreen()));
    await settle(t);
    expect(find.text('Position refusée'), findsOneWidget);
    await close(t);
  });

  testWidgets('sans réseau, la recherche répond avec la zone téléchargée', (t) async {
    installFakes(
      client: OamClient(
        baseUrl: 'https://maps.test',
        httpClient: MockClient((_) async => throw http.ClientException('coupé')),
      ),
      offline: FakeOffline([const Spot(id: 'n1', title: 'Pharmacie hors ligne', point: testDestination)]),
    );
    final controller = explore();
    await t.pumpWidget(testApp(appThemes()['clair']!, const ExploreScreen()));
    await t.enterText(find.byType(TextField), 'pharmacie');
    await t.pump(const Duration(milliseconds: 350));
    await settle(t);
    expect(controller.error.value, isNull);
    expect(find.text('Pharmacie hors ligne'), findsOneWidget);
    await close(t);
  });

  testWidgets('télécharger une zone, l’utiliser, puis la supprimer', (t) async {
    installFakes();
    final offline = Get.find<OfflineService>();
    await t.pumpWidget(testApp(appThemes()['clair']!, const OfflineScreen()));
    await settle(t);
    expect(find.text('5,6 Mo'), findsOneWidget);
    expect(find.text(AppTexts.offlineUse), findsNothing);

    await t.tap(find.byTooltip(AppTexts.offlineDownload));
    await settle(t);
    await t.tap(find.text(AppTexts.offlineUse));
    expect(offline.active.value, isTrue);

    await t.tap(find.byTooltip(AppTexts.offlineDelete));
    await settle(t);
    expect(find.text(AppTexts.offlineUse), findsNothing);
    await close(t);
  });
}
