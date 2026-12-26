import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:openafricamaps/openafricamaps.dart';
import 'package:openafricamaps_mobile/data/repositories/maps_repository.dart';
import 'package:openafricamaps_mobile/features/settings/screens/settings_screen.dart';
import 'package:openafricamaps_mobile/utils/constants/text_strings.dart';
import 'package:openafricamaps_mobile/utils/theme/app_themes.dart';

import 'support/fake_app.dart';

/// Un seul service répond : celui de `192.168.1.6:3005`.
MapsRepository repository() => MapsRepository(
  fakeClient(),
  open: (address) => OamClient(
    baseUrl: address,
    httpClient: MockClient(
      (request) async => request.url.host == '192.168.1.6' && request.url.port == 3005
          ? http.Response('{"data":{"status":"ok"},"meta":{},"attribution":[]}', 200)
          : throw http.ClientException('injoignable'),
    ),
  ),
);

void main() {
  testWidgets('accepte une adresse sans http://', (t) async {
    installFakes();
    final maps = repository();
    await t.runAsync(() => maps.connect(' 192.168.1.6:3005 '));
    expect(maps.address, 'http://192.168.1.6:3005');
    await t.pump(const Duration(seconds: 1)); // écriture du réglage
  });

  testWidgets('garde le service actuel si le nouveau ne répond pas', (t) async {
    installFakes();
    Get.replace(repository());
    final before = Get.find<MapsRepository>().address;
    await t.pumpWidget(testApp(appThemes()['clair']!, const SettingsScreen()));
    await t.tap(find.text(AppTexts.serviceSection));
    await t.pumpAndSettle();
    await t.enterText(find.byType(TextField), '192.168.1.99:3005');
    await t.tap(find.text(AppTexts.connect));
    await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    await t.pump();
    expect(find.text(AppTexts.serviceSilent), findsOneWidget);
    expect(Get.find<MapsRepository>().address, before);
    await t.pump(const Duration(seconds: 9));
  });
}
