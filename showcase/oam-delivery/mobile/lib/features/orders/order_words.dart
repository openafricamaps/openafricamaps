import 'package:oam_delivery/data/models/models.dart';

/// Où en est la commande, en une phrase.
String headlineOf(Order order) {
  final shop = order.kind == OrderKind.shop;
  return switch (order.status) {
    OrderStatus.placed => '${order.title} regarde votre commande',
    OrderStatus.preparing => 'En préparation',
    OrderStatus.ready when order.search == CourierSearch.none => 'Aucun livreur pour l’instant',
    OrderStatus.ready when order.courier == null =>
      shop ? 'Prête, on cherche un livreur' : 'On cherche un livreur',
    OrderStatus.ready when order.timeOf('at_pickup') != null =>
      shop ? 'Le livreur la récupère' : 'Le livreur est au départ',
    OrderStatus.ready => 'Le livreur va la chercher',
    OrderStatus.onTheWay when order.courierArrived => 'Le livreur est là',
    OrderStatus.onTheWay => 'En route vers ${order.dropoff.label}',
    OrderStatus.delivered => 'Remise',
    OrderStatus.refused => 'Le commerce ne peut pas',
    OrderStatus.cancelled => 'Annulée',
    OrderStatus.returned => 'Repartie avec le livreur',
  };
}

/// La part du chemin faite, pour le bord de la cuvette. Ce sont des étapes, pas
/// une mesure du temps.
double progressOf(Order order) => switch (order.status) {
  OrderStatus.placed => 0.08,
  OrderStatus.preparing => order.courier == null ? 0.3 : 0.4,
  OrderStatus.ready => order.courier == null ? (order.kind == OrderKind.shop ? 0.5 : 0.15) : 0.6,
  OrderStatus.onTheWay => order.courierArrived ? 0.94 : 0.8,
  OrderStatus.delivered => 1,
  _ => 0,
};

typedef StepMark = ({String label, DateTime? at});

/// Les étapes de la commande, faites et à venir.
List<StepMark> stepsOf(Order order) => [
  (label: order.kind == OrderKind.shop ? 'Commande envoyée' : 'Demande envoyée', at: order.createdAt),
  if (order.kind == OrderKind.shop) (label: 'Acceptée par le commerce', at: order.timeOf('accepted')),
  if (order.kind == OrderKind.shop) (label: 'Prête', at: order.timeOf('ready')),
  (label: 'Livreur trouvé', at: order.courier == null ? null : order.timeOf('courier_found')),
  (
    label: order.kind == OrderKind.shop ? 'Partie du commerce' : 'Prise par le livreur',
    at: order.timeOf('picked_up'),
  ),
  (label: 'Livreur à la porte', at: order.timeOf('at_door')),
  (label: 'Remise', at: order.timeOf('delivered')),
];
