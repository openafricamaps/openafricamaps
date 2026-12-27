import 'package:flutter_test/flutter_test.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/outbox.dart';
import 'package:oam_delivery/features/courier/tour_steps.dart';

import 'support/samples.dart';

FieldStep step(String action, [String orderId = 'o1']) =>
    FieldStep(orderId: orderId, action: action, label: action);

void main() {
  // Deux commandes au même commerce, deux clients.
  Tour two() => Tour.fromJson(
    tour([
      stop('pickup:s1', [stopOrder('o1', 'K4 27'), stopOrder('o2', 'M8 05')]),
      stop('dropoff:o1', [stopOrder('o1', 'K4 27')]),
      stop('dropoff:o2', [stopOrder('o2', 'M8 05')]),
    ]),
  );
  List<String> ids(Tour tour) => [for (final stop in tour.stops) stop.id];

  test('arriver au commerce vaut pour toutes ses commandes, pas pour les clients', () {
    final next = applyStep(two(), step('at-pickup'));
    expect(next.stops.map((stop) => stop.arrived), [true, false, false]);
  });

  test('le commerce ne quitte la tournée qu’avec sa dernière commande', () {
    final one = applyStep(two(), step('pick-up'));
    expect(ids(one), ['pickup:s1', 'dropoff:o1', 'dropoff:o2']);
    expect(one.stops.first.orders.single.id, 'o2');
    expect(ids(applyStep(one, step('pick-up', 'o2'))), ['dropoff:o1', 'dropoff:o2']);
  });

  test('une remise retire l’arrêt du client', () {
    expect(ids(applyStep(two(), step('deliver', 'o2'))), ['pickup:s1', 'dropoff:o1']);
  });

  test('laisser une course la retire partout', () {
    final next = applyStep(two(), step('leave'));
    expect(ids(next), ['pickup:s1', 'dropoff:o2']);
    expect(next.stops.first.orders.single.id, 'o2');
  });
}
