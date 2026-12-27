import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:maplibre_gl_platform_interface/maplibre_gl_platform_interface.dart'
    show CameraMoveReason;
import 'package:openafricamaps/openafricamaps.dart';
import 'package:url_launcher_platform_interface/url_launcher_platform_interface.dart';

import 'support/fake_launcher.dart';
import 'support/fake_map.dart';

const _center = GeoPoint(12.6392, -8.0028);

void main() {
  late FakeMap map;
  final client = OamClient(baseUrl: 'https://maps.test');
  setUp(() => map = FakeMap.install());

  Future<void> show(
    WidgetTester tester, {
    OamMapTheme theme = OamMapTheme.light,
    List<OamMarker> markers = const [],
    ValueChanged<OamMapController>? onReady,
    ValueChanged<OamMarker>? onMarkerTap,
    bool showCredits = true,
    String? style,
  }) => tester.pumpWidget(
    MaterialApp(
      home: OamMap(
        client: client,
        center: _center,
        theme: theme,
        markers: markers,
        lines: const [
          OamLine(id: 'route', points: [_center, GeoPoint(12.65, -7.98)]),
          OamLine(id: 'too-short', points: [_center]),
        ],
        position: _center,
        onReady: onReady,
        onMarkerTap: onMarkerTap,
        showCredits: showCredits,
        style: style,
      ),
    ),
  );

  testWidgets('draws once the style is there, then follows the widget', (tester) async {
    OamMapController? controller;
    await show(tester, onReady: (ready) => controller = ready);
    await tester.pump();
    expect(controller, isNull);

    // Given before the style: it must not be lost, nor sent to a missing source.
    await show(
      tester,
      markers: const [OamMarker(id: 'a', point: _center)],
    );
    await map.loadStyle();
    await tester.pumpAndSettle();
    expect(map.layers, hasLength(8));
    expect(map.idsIn('oam-sdk-markers'), ['a']);
    expect(map.idsIn('oam-sdk-lines'), ['route']);
    expect(map.idsIn('oam-sdk-position'), ['position']);

    await show(
      tester,
      markers: const [OamMarker(id: 'b', point: _center)],
    );
    await tester.pump();
    expect(map.idsIn('oam-sdk-markers'), ['b']);
  });

  testWidgets('draws again after a change of theme, and is ready only once', (tester) async {
    var ready = 0;
    const markers = [OamMarker(id: 'a', point: _center)];
    await show(tester, markers: markers, onReady: (_) => ready++);
    await tester.pump();
    await map.loadStyle();
    await tester.pumpAndSettle();
    expect(ready, 1);

    await show(tester, theme: OamMapTheme.dark, markers: markers, onReady: (_) => ready++);
    await tester.pump();
    await map.loadStyle();
    await tester.pumpAndSettle();
    expect(map.layers, hasLength(8));
    expect(map.idsIn('oam-sdk-markers'), ['a']);
    expect(ready, 1);
  });

  testWidgets('says which marker was tapped', (tester) async {
    final tapped = <String>[];
    await show(
      tester,
      markers: const [OamMarker(id: 'a', point: _center)],
      onMarkerTap: (marker) => tapped.add(marker.id),
    );
    await tester.pump();
    await map.loadStyle();
    await tester.pumpAndSettle();
    map.tap('oam-sdk-markers', 'a');
    map.tap('another-layer', 'a');
    map.tap('oam-sdk-markers', 'gone');
    expect(tapped, ['a']);
  });

  testWidgets('fits one point, many points, or none', (tester) async {
    late OamMapController controller;
    await show(tester, onReady: (ready) => controller = ready);
    await tester.pump();
    await map.loadStyle();
    await tester.pumpAndSettle();
    await controller.fit([]);
    expect(map.cameraMoves, 0);
    await controller.fit([_center]);
    await controller.fit([_center, const GeoPoint(12.65, -7.98)]);
    expect(map.cameraMoves, 2);

    await tester.pumpWidget(const SizedBox());
    await controller.moveTo(_center);
    expect(map.cameraMoves, 2, reason: 'the map is closed');
  });

  group('credits', () {
    final text = find.textContaining('OpenStreetMap');
    final badge = find.byType(OamCredits);
    late FakeLauncher launcher;
    setUp(() => UrlLauncherPlatform.instance = launcher = FakeLauncher());

    testWidgets('name OpenStreetMap for five seconds, then only the icon stays', (tester) async {
      await show(tester);
      await tester.pump(const Duration(milliseconds: 4900));
      expect(text, findsOneWidget);
      await tester.pump(const Duration(milliseconds: 100));
      expect(text, findsNothing);
      expect(find.bySemanticsLabel('© OpenStreetMap · OpenAfricaMaps'), findsOneWidget);
      await tester.tap(badge);
      expect(launcher.opened, ['https://maps.test/legal']);
      await show(tester, showCredits: false);
      expect(badge, findsNothing);
    });

    testWidgets('keep the icon only once the user touches the map', (tester) async {
      await show(tester);
      await tester.pump();
      map.onCameraMoveStartedPlatform(CameraMoveReason.programmatic);
      await tester.pump();
      expect(text, findsOneWidget);
      map.onCameraMoveStartedPlatform(CameraMoveReason.gesture);
      await tester.pump();
      expect(text, findsNothing);
      expect(badge, findsOneWidget);
    });

    testWidgets('show the licence in the app when the map works without a network', (tester) async {
      await show(tester, style: '{}');
      await tester.pump(const Duration(seconds: 5));
      await tester.tap(badge);
      await tester.pump();
      expect(find.textContaining('ODbL 1.0'), findsOneWidget);
      expect(launcher.opened, isEmpty);
      await tester.tap(badge);
      expect(launcher.opened, ['https://maps.test/legal']);
      await tester.pump(const Duration(seconds: 10));
      expect(text, findsNothing);
    });
  });
}
