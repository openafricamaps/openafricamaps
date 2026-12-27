import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/data/services/gps.dart';
import 'package:oam_delivery/data/services/outbox.dart';
import 'package:oam_delivery/data/services/tracker.dart';
import 'package:oam_delivery/features/courier/courier_controller.dart';
import 'package:openafricamaps/openafricamaps.dart' show GeoPoint;

import 'support/samples.dart';
import 'support/world.dart';

FieldStep step(String action) =>
    FieldStep(orderId: 'o1', action: action, label: action, body: const {'code': '4271'});

void main() {
  late World world;
  setUp(() async {
    await openStorage();
    final api = FakeApi()
      ..on('GET /courier', courierState())
      ..on('GET /courier/tour', simpleTour())
      ..on('GET /courier/available', <Object?>[])
      ..on('POST /courier/positions', {'saved': 1});
    for (final action in ['at-pickup', 'pick-up', 'at-door', 'deliver']) {
      api.on('POST /courier/orders/o1/$action', action == 'deliver' ? tour([]) : simpleTour());
    }
    world = await openWorld(user: courier, api: api);
    await pumpEventQueue();
  });
  tearDown(closeWorld);

  test('les étapes faites sans réseau partent dans l’ordre à son retour', () async {
    final courier = CourierController.to;
    world.api.offline = true;
    for (final action in ['at-pickup', 'pick-up', 'at-door', 'deliver']) {
      await courier.run(step(action));
    }
    expect(Outbox.to.waiting, hasLength(4));
    expect(courier.stops, isEmpty, reason: 'l’écran a avancé sans attendre');

    world.api.asked.clear();
    world.api.offline = false;
    await courier.flush();
    expect(Outbox.to.waiting, isEmpty);
    expect(
      [
        for (final one in world.api.asked)
          if (one.route.contains('/orders/o1/')) one.route.split('/').last,
      ],
      ['at-pickup', 'pick-up', 'at-door', 'deliver'],
    );
    expect(world.api.lastBody('POST /courier/orders/o1/deliver'), {'code': '4271'});
  });

  test('une étape refusée au retour du réseau est dite, et la vraie tournée revient', () async {
    final courier = CourierController.to;
    world.api.offline = true;
    await courier.run(step('deliver'));
    world.api
      ..offline = false
      ..on(
        'POST /courier/orders/o1/deliver',
        const Refusal(422, 'BAD_CODE', 'Ce n’est pas le bon code.', 'code'),
      );
    await courier.flush();
    expect(Outbox.to.refused.value, contains('pas le bon code'));
    expect(courier.stops, hasLength(2));
  });

  test('une panne du serveur ne perd pas l’étape', () async {
    world.api.offline = true;
    await CourierController.to.run(step('at-pickup'));
    world.api
      ..offline = false
      ..on('POST /courier/orders/o1/at-pickup', const Refusal(503, 'DOWN', 'Un instant.'));
    await CourierController.to.flush();
    expect(Outbox.to.waiting, hasLength(1));
    expect(Outbox.to.refused.value, isNull);
  });

  test('les étapes en attente survivent à la fermeture de l’application', () async {
    world.api.offline = true;
    await CourierController.to.run(step('at-pickup'));
    Get.reset();
    await openWorld(user: courier, api: world.api);
    await pumpEventQueue();
    expect(Outbox.to.waiting.single.action, 'at-pickup');
  });

  test('un mauvais code, en ligne, reste sur l’écran de remise', () async {
    world.api.on('POST /courier/orders/o1/deliver', const Refusal(422, 'BAD_CODE', 'Non.', 'code'));
    await expectLater(CourierController.to.run(step('deliver')), throwsA(isA<ApiException>()));
    expect(Outbox.to.waiting, isEmpty);
    expect(CourierController.to.stops, hasLength(2));
  });

  test('les positions prises sans réseau partent ensemble, par lots de 200', () async {
    final tracker = Tracker.to;
    world.api.offline = true;
    for (var i = 0; i < 250; i++) {
      world.gps.moves.add((
        point: GeoPoint(12.6 + i / 10000, -8),
        heading: 10,
        speed: 90,
        accuracy: 5,
        at: DateTime(2026).add(Duration(seconds: i)),
      ));
    }
    await pumpEventQueue();
    await tracker.send();
    world.api
      ..offline = false
      ..asked.clear();
    await tracker.send();
    await tracker.send();
    final sent = [
      for (final one in world.api.asked)
        if (one.route == 'POST /courier/positions') one.body!['points'] as List<dynamic>,
    ];
    expect(sent.map((points) => points.length), [200, 50]);
    expect((sent.first.first as Map)['speed'], 70, reason: 'le serveur refuse au-delà');
  });

  test('la liaison directe passe avant la demande HTTP', () async {
    world.live.takes = true;
    world.gps.moves.add((
      point: const GeoPoint(12.6, -8),
      heading: null,
      speed: null,
      accuracy: null,
      at: DateTime(2026),
    ));
    await pumpEventQueue();
    await Tracker.to.send();
    expect(world.live.sent, hasLength(1));
    expect(world.api.times('POST /courier/positions'), 0);
  });

  test('une position jouée ne se mélange pas aux vraies', () async {
    final tracker = Tracker.to..drive(const [GeoPoint(12.6, -8), GeoPoint(12.61, -8)]);
    final Fix played = tracker.fix.value!;
    world.gps.moves.add((
      point: const GeoPoint(48, 2),
      heading: null,
      speed: null,
      accuracy: null,
      at: DateTime(2026),
    ));
    await pumpEventQueue();
    expect(tracker.simulated.value, isTrue);
    expect(tracker.fix.value, played);
    tracker.park();
  });
}
