import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/outbox.dart';

/// Ce que devient la tournée après une étape, sans attendre le serveur : hors
/// réseau, le livreur continue. La vraie tournée remplace celle-ci dès qu'elle arrive.
Tour applyStep(Tour tour, FieldStep step) {
  bool serves(TourStop stop) => stop.orders.any((order) => order.id == step.orderId);
  Tour change(bool pickup, TourStop? Function(TourStop) next) => tour.withStops([
    for (final stop in tour.stops)
      if (stop.isPickup == pickup && serves(stop)) ?next(stop) else stop,
  ]);
  TourStop? without(TourStop stop) {
    final left = [
      for (final order in stop.orders)
        if (order.id != step.orderId) order,
    ];
    return left.isEmpty ? null : stop.copyWith(orders: left);
  }

  return switch (step.action) {
    'at-pickup' => change(true, (stop) => stop.copyWith(arrived: true)),
    'pick-up' => change(true, without),
    'at-door' => change(false, (stop) => stop.copyWith(arrived: true)),
    'deliver' || 'return' => change(false, without),
    'leave' => tour.withStops([
      for (final stop in tour.stops)
        if (serves(stop)) ?without(stop) else stop,
    ]),
    _ => tour,
  };
}
