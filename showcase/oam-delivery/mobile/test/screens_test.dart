import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:oam_delivery/app.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/live.dart';
import 'package:oam_delivery/features/account/settings.dart';
import 'package:oam_delivery/features/market/cart.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

import 'support/fake_map.dart';
import 'support/samples.dart' as samples;
import 'support/world.dart';

Finder id(String identifier) => find.bySemanticsIdentifier(identifier);

void main() {
  late World world;

  setUpAll(() async {
    // Les vraies polices : une boîte grise n'a pas la largeur d'un mot.
    for (final (family, file) in [('Anek', 'AnekLatin-latin.ttf'), ('AnekExt', 'AnekLatin-latin-ext.ttf')]) {
      final loader = FontLoader(family)..addFont(rootBundle.load('assets/fonts/$file'));
      await loader.load();
    }
  });

  setUp(() async {
    await openStorage();
    FakeMap.install();
  });
  tearDown(closeWorld);

  Future<void> open(
    WidgetTester tester, {
    Json? user,
    FakeApi? api,
    Size size = const Size(390, 844),
    double text = 1,
    AppTheme theme = AppTheme.light,
  }) async {
    tester.view
      ..physicalSize = size * 2
      ..devicePixelRatio = 2;
    tester.platformDispatcher.textScaleFactorTestValue = text;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await tester.runAsync(() async {
      world = await openWorld(user: user, api: api);
      Settings.to.choose(theme);
      // Les premières lectures sont parties hors du temps joué des tests d'écran.
      await Future<void>.delayed(const Duration(milliseconds: 60));
    });
    await tester.pumpWidget(const DeliveryApp());
    await settle(tester);
  }

  FakeApi clientApi() => FakeApi()
    ..on('GET /shops', [samples.shop(), samples.shop(id: 's2', name: 'Boulangerie du Pont', open: false)])
    ..on('GET /shops/s1', {
      ...samples.shop(),
      'products': [
        samples.product('p1', 'Riz au gras', 1500),
        samples.product('p2', 'Tô sauce gombo', 1000, available: false),
      ],
    })
    ..on('GET /orders/active', <Object?>[])
    ..on('GET /orders', {'rows': <Object?>[], 'next': null, 'total': 0})
    ..on('GET /addresses', [
      {'id': 'a1', 'label': 'Maison', 'place': samples.home, 'note': 'Portail bleu'},
    ])
    ..on('POST /quotes', samples.quote())
    ..on('POST /orders', samples.order());

  FakeApi courierApi({Json? tour, Json? state}) => FakeApi()
    ..on('GET /courier', state ?? samples.courierState())
    ..on('GET /courier/tour', tour ?? samples.simpleTour(atPickup: true))
    ..on('GET /courier/available', [samples.available()])
    ..on('GET /courier/earnings', samples.earnings())
    ..on('GET /courier/orders', {'rows': <Object?>[], 'next': null, 'total': 0});

  testWidgets('le marché se regarde sans compte, et dit ce qui est fermé', (tester) async {
    await open(tester, api: clientApi());
    expect(find.text('La Cuvette'), findsOneWidget);
    expect(find.text('Ouvre demain à 08:00'), findsOneWidget);
    await tester.tap(id('only-open'));
    await settle(tester);
    expect(find.text('Boulangerie du Pont'), findsNothing);
  });

  testWidgets('du panier à la commande : le prix du serveur, ligne par ligne', (tester) async {
    await open(tester, user: client, api: clientApi());
    await tester.tap(id('deliver-to'));
    await settle(tester);
    await tester.tap(id('spot-maison'));
    await settle(tester);
    await tester.tap(find.text('La Cuvette'));
    await settle(tester);
    expect(find.text('Épuisé'), findsOneWidget);
    expect(id('product-to-sauce-gombo-add'), findsNothing, reason: 'un produit épuisé ne s’ajoute pas');
    final add = tester.getSemantics(id('product-riz-au-gras-add')).id;
    await tester.tap(id('product-riz-au-gras-add'));
    await settle(tester);
    expect(
      tester.getSemantics(id('product-riz-au-gras-add')).id,
      add,
      reason: 'le lecteur d’écran reste sur « Ajouter », il ne glisse pas sur « Enlever »',
    );
    await tester.tap(id('product-riz-au-gras-add'));
    await settle(tester);
    await tester.tap(id('open-cart'));
    await settle(tester);
    expect(find.text('Prise en charge'), findsOneWidget);
    expect(find.text('En espèces, au livreur'), findsOneWidget);
    expect(world.api.lastBody('POST /quotes')!['items'], [
      {'productId': 'p1', 'quantity': 2},
    ]);
    await tester.tap(id('order-send'));
    await settle(tester);
    expect(world.api.lastBody('POST /orders')!['quoteId'], 'q1');
    expect(find.text('La Cuvette regarde votre commande'), findsOneWidget);
    expect(find.text('K4 27'), findsWidgets);
    expect(Cart.to.count, 0);
  });

  testWidgets('hors zone, le prix laisse place à la raison', (tester) async {
    await open(
      tester,
      user: client,
      api: clientApi()
        ..on('POST /quotes', const Refusal(422, 'OUT_OF_ZONE', 'La Cuvette ne livre pas jusque-là.')),
    );
    await tester.tap(id('deliver-to'));
    await settle(tester);
    await tester.tap(id('spot-maison'));
    await settle(tester);
    await tester.tap(find.text('La Cuvette'));
    await settle(tester);
    await tester.tap(id('product-riz-au-gras-add'));
    await settle(tester);
    await tester.tap(id('open-cart'));
    await settle(tester);
    expect(find.text('La Cuvette ne livre pas jusque-là.'), findsOneWidget);
    await tester.tap(id('order-send'));
    await settle(tester);
    expect(world.api.times('POST /orders'), 0);
  });

  testWidgets('la commande change sous les yeux du client', (tester) async {
    await open(tester, user: client, api: clientApi()..on('GET /orders/active', [samples.order()]));
    await tester.tap(id('tab-orders'));
    await settle(tester);
    await tester.tap(id('running-K4 27'));
    await settle(tester);
    world.live.announce(
      OrderChanged(
        Order.fromJson(samples.order(status: 'preparing', search: 'searching', events: ['accepted'])),
      ),
    );
    await settle(tester);
    expect(find.text('En préparation'), findsOneWidget);
    expect(id('order-cancel'), findsNothing, reason: 'le plat est sur le feu');
  });

  testWidgets('sans réseau, l’écran le dit et garde ce qu’il a lu', (tester) async {
    final api = clientApi();
    await open(tester, user: client, api: api);
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    api.offline = true;
    await tester.drag(find.text('La Cuvette'), const Offset(0, 400));
    await settle(tester);
    expect(find.textContaining('Hors connexion. Dernière lecture à'), findsOneWidget);
    expect(find.text('La Cuvette'), findsOneWidget);
  });

  testWidgets('le livreur prend, puis remet avec le bon code', (tester) async {
    final api = courierApi();
    await open(tester, user: courier, api: api);
    await tester.tap(id('stop-open'));
    await settle(tester);
    api.on(
      'POST /courier/orders/o1/pick-up',
      samples.tour([
        samples.stop('dropoff:o1', [samples.stopOrder('o1', 'K4 27')], arrived: true, collect: 3700),
      ]),
    );
    await tester.tap(id('pick-K4 27'));
    await settle(tester);
    await tester.tap(id('stop-open'));
    await settle(tester);
    expect(find.text('Recevoir en espèces'), findsOneWidget);

    Future<void> type(String code) async {
      for (final digit in code.split('')) {
        await tester.scrollUntilVisible(id('key-$digit'), 80, scrollable: find.byType(Scrollable).last);
        await tester.tap(id('key-$digit'));
        await tester.pump();
      }
      await tester.tap(id('deliver'));
      await settle(tester);
    }

    api.on(
      'POST /courier/orders/o1/deliver',
      const Refusal(422, 'BAD_CODE', 'Ce n’est pas le bon code. 4 essais restent.', 'code'),
    );
    await type('1111');
    expect(find.textContaining('pas le bon code'), findsOneWidget);
    api.on('POST /courier/orders/o1/deliver', samples.tour([]));
    await type('4271');
    expect(api.lastBody('POST /courier/orders/o1/deliver'), {'code': '4271'});
    expect(find.text('On vous appelle dès qu’il y a une course'), findsOneWidget);
  });

  testWidgets('une course proposée passe devant, puis s’éteint', (tester) async {
    await open(
      tester,
      user: courier,
      api: courierApi(tour: samples.tour([])),
    );
    world.live.announce(Offered(AvailableOrder.fromJson(samples.available(id: 'o8', code: 'T3 90'))));
    await settle(tester);
    expect(id('offer-take'), findsOneWidget);
    world.live.announce(const OfferClosed('o8'));
    await settle(tester);
    expect(id('offer-take'), findsNothing);
  });

  testWidgets('sans calcul de route, aucune durée n’est inventée', (tester) async {
    await open(
      tester,
      user: courier,
      api: courierApi(
        tour: samples.tour([
          {
            ...samples.stop('dropoff:o1', [samples.stopOrder('o1', 'K4 27')]),
            'arriveAt': null,
          },
          {
            ...samples.stop('dropoff:o2', [samples.stopOrder('o2', 'M8 05')]),
            'arriveAt': null,
          },
        ], method: 'distance'),
      ),
    );
    expect(find.textContaining('à vol d’oiseau, sans durée'), findsOneWidget);
    expect(find.textContaining('vers '), findsNothing);
  });

  testWidgets('un dossier en attente ne propose pas de prendre son service', (tester) async {
    await open(
      tester,
      user: courier,
      api: courierApi(state: samples.courierState(review: 'pending', online: false)),
    );
    expect(find.text('Votre dossier est à l’étude'), findsOneWidget);
    expect(id('service-switch'), findsNothing);
  });

  group('tous les écrans tiennent', () {
    for (final (size, text, theme) in [
      (const Size(320, 640), 1.0, AppTheme.light),
      (const Size(360, 740), 1.6, AppTheme.dark),
      (const Size(820, 1180), 1.0, AppTheme.black),
    ]) {
      final name = '${size.width.round()} px, texte × $text, ${theme.name}';

      testWidgets('client : $name', (tester) async {
        await open(tester, user: client, api: clientApi(), size: size, text: text, theme: theme);
        await _checkGuidelines(tester);
        for (final tab in ['parcel', 'orders', 'me', 'market']) {
          await tester.tap(id('tab-$tab'));
          await settle(tester);
          await _checkGuidelines(tester);
        }
        await tester.tap(id('shop-la-cuvette'));
        await settle(tester);
        await tester.tap(id('product-riz-au-gras-add'));
        await settle(tester);
        await _checkGuidelines(tester);
        await tester.tap(id('open-cart'));
        await settle(tester);
        await _checkGuidelines(tester);
      });

      testWidgets('livreur : $name', (tester) async {
        await open(tester, user: courier, api: courierApi(), size: size, text: text, theme: theme);
        await _checkGuidelines(tester);
        for (final tab in ['board', 'earnings', 'me', 'tour']) {
          await tester.tap(id('tab-$tab'));
          await settle(tester);
          await _checkGuidelines(tester);
        }
        await tester.scrollUntilVisible(id('stop-open'), 100, scrollable: find.byType(Scrollable).first);
        await tester.ensureVisible(id('stop-open'));
        await settle(tester);
        await tester.tap(id('stop-open'));
        await settle(tester);
        expect(id('pick-K4 27'), findsOneWidget);
        await _checkGuidelines(tester);
      });
    }
  });
}

/// Les cuvettes respirent et les minuteries tournent : `pumpAndSettle` ne finirait jamais.
Future<void> settle(WidgetTester tester) async {
  for (var i = 0; i < 12; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _checkGuidelines(WidgetTester tester) async {
  expect(tester.takeException(), isNull);
  await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
  await expectLater(
    tester,
    meetsGuideline(const MinimumTapTargetGuideline(size: Size(44, 44), link: 'WCAG 2.5.5')),
  );
  await expectLater(tester, meetsGuideline(const _DrawnContrast()));
}

/// Mesure le texte tel qu'il est dessiné, donc aussi un texte effacé ou caché.
///
/// Flutter dessine ici à un pixel par point : le lissage pâlit les lettres fines, et un texte
/// de 16:1 peut en mesurer 4,2. Le seuil exact, 4,5:1, est vérifié sur les couleurs elles-mêmes
/// dans `colors_test.dart`.
class _DrawnContrast extends MinimumTextContrastGuideline {
  const _DrawnContrast();
  @override
  double targetContrastRatio(double? fontSize, {required bool bold}) => 3;
}
