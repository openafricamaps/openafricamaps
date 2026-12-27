import 'dart:async';

import 'package:get/get.dart';
import 'package:oam_delivery/common/load.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/data/services/gps.dart';
import 'package:oam_delivery/data/services/live.dart';
import 'package:oam_delivery/data/services/outbox.dart';
import 'package:oam_delivery/data/services/tracker.dart';
import 'package:oam_delivery/features/courier/tour_steps.dart';
import 'package:oam_delivery/utils/device/haptics.dart';

/// Le travail d'un livreur : son service, sa tournée, ce qu'on lui propose.
class CourierController extends GetxController {
  static CourierController get to => Get.find();

  late final state = Load<CourierState>(CourierRepository.state);
  late final tour = Load<Tour>(CourierRepository.tour);
  late final board = Load<List<AvailableOrder>>(CourierRepository.board);
  late final earnings = Load<Earnings>(CourierRepository.earnings);
  late final past = Load<Page<OrderRow>>(CourierRepository.history);
  final older = <OrderRow>[].obs;
  final nextPage = Rxn<String>();

  /// Les propositions qui attendent une réponse, la plus ancienne d'abord.
  final offers = <AvailableOrder>[].obs;
  final switching = false.obs;

  final _outbox = Outbox.to;
  StreamSubscription<LiveEvent>? _events;
  final _workers = <Worker>[];
  Timer? _retry;

  bool get online => state.value.value?.online ?? false;
  List<TourStop> get stops => tour.value.value?.stops ?? const [];

  @override
  void onInit() {
    super.onInit();
    _events = Live.to.events.listen(_hear);
    _workers
      ..add(ever(Api.to.me, (_) => refreshAll()))
      ..add(
        ever(state.value, (now) {
          if (now == null) return;
          now.online ? unawaited(Tracker.to.start()) : unawaited(Tracker.to.stop());
        }),
      )
      ..add(
        ever(past.value, (page) {
          older.clear();
          nextPage.value = page?.next;
        }),
      );
    // Le direct peut rester coupé quand l'API répond : on réessaie aussi sans lui.
    _retry = Timer.periodic(const Duration(seconds: 8), (_) => flush());
    refreshAll();
  }

  @override
  void onClose() {
    _events?.cancel();
    _retry?.cancel();
    for (final worker in _workers) {
      worker.dispose();
    }
    super.onClose();
  }

  Future<void> refreshAll() async {
    if (Api.to.me.value?.role != Role.courier) {
      for (final load in [state, tour, board, earnings, past]) {
        load.clear();
      }
      offers.clear();
      await Tracker.to.stop();
      return;
    }
    await flush();
    await Future.wait([state(), _readTour(), board()]);
  }

  /// Une tournée lue pendant que des étapes attendent serait en retard sur le terrain.
  Future<void> _readTour() async {
    if (_outbox.waiting.isEmpty) await tour();
  }

  Future<void> goOnline(bool online) async {
    switching.value = true;
    try {
      state.set(await CourierRepository.online(online, online ? Gps.to.last.value?.point : null));
      if (!online) offers.clear();
      await Haptics.light();
      unawaited(board());
    } finally {
      switching.value = false;
    }
  }

  /// Une étape faite : l'écran avance tout de suite, le serveur suit.
  Future<void> run(FieldStep step) async {
    final confirmed = await _outbox.run(step);
    if (confirmed != null) {
      tour.set(confirmed);
    } else if (tour.value.value case final now?) {
      tour.value.value = applyStep(now, step);
    }
    if (step.action == 'deliver' || step.action == 'return') {
      unawaited(Haptics.success());
      unawaited(state());
    }
  }

  Future<void> flush() async {
    if (_outbox.waiting.isEmpty) return;
    final last = await _outbox.flush();
    if (_outbox.waiting.isNotEmpty) return;
    // Un refus au milieu : seule la vraie tournée dit où on en est.
    if (last == null || _outbox.refused.value != null) return tour();
    tour.set(last);
  }

  Future<void> take(AvailableOrder order) async {
    try {
      tour.set(await CourierRepository.step(order.orderId, 'take', null));
      unawaited(Haptics.success());
    } finally {
      // Prise ou perdue, elle n'est plus à proposer.
      _forget(order.orderId);
      unawaited(Future.wait([board(), state()]));
    }
  }

  Future<void> pass(AvailableOrder order) async {
    offers.removeWhere((one) => one.orderId == order.orderId);
    try {
      await CourierRepository.decline(order.orderId);
    } on Exception {
      // Elle s'éteindra seule à la fin de son délai.
    }
  }

  Future<void> morePast() async {
    final cursor = nextPage.value;
    if (cursor == null) return;
    nextPage.value = null;
    try {
      final page = (await CourierRepository.history(cursor: cursor)).value;
      older.addAll(page.rows);
      nextPage.value = page.next;
    } on Exception {
      nextPage.value = cursor;
    }
  }

  void _forget(String orderId) {
    offers.removeWhere((one) => one.orderId == orderId);
    final rows = board.value.value;
    if (rows != null) board.value.value = rows.where((one) => one.orderId != orderId).toList();
  }

  void _hear(LiveEvent event) {
    if (Api.to.me.value?.role != Role.courier) return;
    switch (event) {
      case Offered(:final offer):
        _forget(offer.orderId);
        offers.add(offer);
        unawaited(Haptics.success());
        unawaited(board());
      case OfferClosed(:final orderId):
        _forget(orderId);
      case TourChanged(tour: final next):
        if (_outbox.waiting.isEmpty) tour.set(next);
      case CaughtUp():
        unawaited(refreshAll());
      case OrderChanged() || CourierMoved():
        break;
    }
  }
}
