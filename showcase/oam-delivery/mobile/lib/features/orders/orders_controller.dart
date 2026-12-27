import 'dart:async';

import 'package:get/get.dart';
import 'package:oam_delivery/common/load.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/data/services/live.dart';

/// Les commandes en cours d'un client, tenues à jour en direct, et les anciennes.
class OrdersController extends GetxController {
  static OrdersController get to => Get.find();

  final live = <String, Order>{}.obs;

  /// Plus frais que la commande : une position arrive toutes les deux secondes.
  final moves = <String, ({Position position, Eta? eta})>{}.obs;
  late final active = Load<List<Order>>(OrdersRepository.active);
  late final past = Load<Page<OrderRow>>(OrdersRepository.history);
  final older = <OrderRow>[].obs;
  final next = Rxn<String>();
  StreamSubscription<LiveEvent>? _events;

  @override
  void onInit() {
    super.onInit();
    _events = Live.to.events.listen(_hear);
    ever(active.value, (rows) {
      if (rows == null) return;
      live.assignAll({for (final order in rows) order.id: order});
    });
    ever(past.value, (page) {
      older.clear();
      next.value = page?.next;
    });
    ever(Api.to.me, (_) => refreshAll());
    refreshAll();
  }

  @override
  void onClose() {
    _events?.cancel();
    super.onClose();
  }

  Future<void> refreshAll() async {
    if (Api.to.me.value?.role != Role.client) {
      active.clear();
      past.clear();
      live.clear();
      moves.clear();
      return;
    }
    await Future.wait([active(), past()]);
  }

  void put(Order order) {
    live[order.id] = order;
    if (!order.status.isOver) return;
    moves.remove(order.id);
    unawaited(past());
  }

  Future<void> more() async {
    final cursor = next.value;
    if (cursor == null) return;
    next.value = null;
    try {
      final page = (await OrdersRepository.history(cursor: cursor)).value;
      older.addAll(page.rows);
      next.value = page.next;
    } on Exception {
      // Le bouton revient : la personne réessaiera.
      next.value = cursor;
    }
  }

  void _hear(LiveEvent event) {
    if (Api.to.me.value?.role != Role.client) return;
    switch (event) {
      case OrderChanged(:final order):
        put(order);
      case CourierMoved(:final orderId, :final position, :final eta):
        moves[orderId] = (position: position, eta: eta);
      case CaughtUp():
        unawaited(refreshAll());
      case Offered() || OfferClosed() || TourChanged():
        break;
    }
  }
}
