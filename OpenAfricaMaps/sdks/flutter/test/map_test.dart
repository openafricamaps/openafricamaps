import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:maplibre_gl_platform_interface/maplibre_gl_platform_interface.dart'
    show CameraMoveReason;
import 'package:openafricamaps/openafricamaps.dart';
import 'package:url_launcher_platform_interface/url_launcher_platform_interface.dart';

import 'support/fake_launcher.dart';
import 'support/fake_map.dart';

const _center = GeoPoint(12.6392, -8.0028);
const _pixel =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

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
    String? lang,
    VoidCallback? onUserMove,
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
        lang: lang,
        onUserMove: onUserMove,
      ),
    ),
  );

  testWidgets('draws once the style is there, then follows the widget', (
    tester,
  ) async {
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
    expect(map.layers, hasLength(10));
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

  testWidgets('draws again after a change of theme, and is ready only once', (
    tester,
  ) async {
    var ready = 0;
    const markers = [OamMarker(id: 'a', point: _center)];
    await show(tester, markers: markers, onReady: (_) => ready++);
    await tester.pump();
    await map.loadStyle();
    await tester.pumpAndSettle();
    expect(ready, 1);

    await show(
      tester,
      theme: OamMapTheme.dark,
      markers: markers,
      onReady: (_) => ready++,
    );
    await tester.pump();
    await map.loadStyle();
    await tester.pumpAndSettle();
    expect(map.layers, hasLength(10));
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
    map.tap('oam-sdk-markers-icon', 'a');
    map.tap('another-layer', 'a');
    map.tap('oam-sdk-markers', 'gone');
    expect(tapped, ['a', 'a']);
  });

  testWidgets('draws an icon, and a picture once it is there', (tester) async {
    final picture = MemoryImage(base64Decode(_pixel));
    await tester.runAsync(() async {
      await show(
        tester,
        markers: [
          const OamMarker(id: 'a', point: _center, icon: OamIcon.shop),
          const OamMarker(
            id: 'b',
            point: _center,
            icon: OamIcon.car,
            color: Color(0xFFFFEB3B),
          ),
          OamMarker(
            id: 'c',
            point: _center,
            icon: OamIcon.image(picture, size: 60),
          ),
          OamMarker(
            id: 'd',
            point: _center,
            icon: OamIcon.image(MemoryImage(Uint8List(3))),
          ),
        ],
      );
      await tester.pump();
      await map.loadStyle();
      await Future<void>.delayed(const Duration(milliseconds: 500));
    });
    expect(
      tester.takeException(),
      isNotNull,
      reason: 'the last picture is not one',
    );

    final [a, b, c, d] = map.propertiesIn('oam-sdk-markers');
    expect(a, containsPair('icon', 'oam-sdk-icon-shop'));
    expect([a['radius'], a['scale'], a['ink']], [14, 0.7, '#FFFFFF']);
    expect(b['ink'], '#241C19');
    expect([c['radius'], c['scale']], [30, 1]);
    expect(d, isNot(contains('picture')));
    expect(d['radius'], 8);
    expect(map.images, {'oam-sdk-icon-shop', 'oam-sdk-icon-car', c['picture']});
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

  testWidgets('tells when the user moves the map, not the application', (
    tester,
  ) async {
    var moves = 0;
    await show(tester, onUserMove: () => moves++);
    await tester.pump();
    map.onCameraMoveStartedPlatform(CameraMoveReason.programmatic);
    expect(moves, 0);
    map.onCameraMoveStartedPlatform(CameraMoveReason.gesture);
    expect(moves, 1);
  });

  group('credits', () {
    final badge = find.byType(OamCredits);
    late FakeLauncher launcher;
    setUp(() => UrlLauncherPlatform.instance = launcher = FakeLauncher());

    testWidgets('are the icon only, and name OpenStreetMap in their window', (
      tester,
    ) async {
      await show(tester, lang: 'fr');
      expect(find.textContaining('OpenStreetMap'), findsNothing);
      // An app without the Material icons would show an empty box.
      expect(find.byType(Icon), findsNothing);
      expect(
        find.bySemanticsLabel(
          '© OpenStreetMap · OpenAfricaMaps — Données et licences',
        ),
        findsOneWidget,
      );
      await tester.tap(badge);
      await tester.pumpAndSettle();
      expect(find.text('Rues et lieux'), findsOneWidget);
      await tester.tap(
        find.textContaining('© OpenStreetMap contributors · ODbL'),
      );
      await tester.tap(find.textContaining('OCHA COD-AB'));
      await tester.tap(find.text('Toutes les licences'));
      expect(launcher.opened, [
        'https://www.openstreetmap.org/copyright',
        'https://data.humdata.org/dashboards/cod',
        'https://maps.test/legal',
      ]);
      await tester.tap(find.text('Fermer'));
      await tester.pumpAndSettle();
      expect(find.text('Rues et lieux'), findsNothing);
      await show(tester, showCredits: false);
      expect(badge, findsNothing);
    });

    testWidgets('close on a tap outside the card only', (tester) async {
      // Without `lang`, the language of the app: English here.
      await show(tester, theme: OamMapTheme.dark, style: '{}');
      await tester.tap(badge);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Administrative borders'));
      await tester.pumpAndSettle();
      expect(find.text('Streets and places'), findsOneWidget);
      await tester.tapAt(const Offset(5, 5));
      await tester.pumpAndSettle();
      expect(find.text('Streets and places'), findsNothing);
    });

    testWidgets('fit a small phone with large text', (tester) async {
      tester.view
        ..physicalSize = const Size(320, 480)
        ..devicePixelRatio = 1;
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(tester.view.reset);
      addTearDown(tester.platformDispatcher.clearAllTestValues);
      await show(tester);
      await tester.tap(badge);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await tester.ensureVisible(find.text('Close'));
      await tester.tap(find.text('Close'));
      await tester.pumpAndSettle();
      expect(find.text('Close'), findsNothing);
    });
  });
}
