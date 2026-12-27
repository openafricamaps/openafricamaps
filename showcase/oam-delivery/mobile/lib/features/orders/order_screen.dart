import 'dart:async';

import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/call.dart';
import 'package:oam_delivery/common/load.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/delivery_map.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/common/widgets/tags.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/features/orders/order_words.dart';
import 'package:oam_delivery/features/orders/orders_controller.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';
import 'package:oam_delivery/utils/theme/motion.dart';

/// Une commande suivie en direct, de la cuisine à la porte.
class OrderScreen extends StatefulWidget {
  const OrderScreen({super.key, required this.id, this.order});
  final String id;
  final Order? order;
  @override
  State<OrderScreen> createState() => _OrderScreenState();
}

class _OrderScreenState extends State<OrderScreen> {
  final _orders = OrdersController.to;
  late final _load = Load<Order>(() => OrdersRepository.read(widget.id));
  late final Worker _follow;

  @override
  void initState() {
    super.initState();
    final known = _orders.live[widget.id] ?? widget.order;
    if (known != null) _load.value.value = known;
    _load();
    _follow = ever(_orders.live, (rows) {
      final fresh = rows[widget.id];
      if (fresh == null || identical(fresh, _load.value.value)) return;
      if (fresh.status != _load.value.value?.status) unawaited(Haptics.light());
      _load.set(fresh);
    });
  }

  @override
  void dispose() {
    _follow.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Obx(
    () => AppPage(
      title: _load.value.value?.code ?? 'Commande',
      staleSince: _load.staleSince.value,
      actions: [
        if (_load.value.value?.demo ?? false)
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: DemoTag(color: context.colors.onPlate),
          ),
      ],
      body: LoadView(
        _load,
        builder: (order) => _Body(order: order, onChanged: _load.set),
      ),
    ),
  );
}

class _Body extends StatelessWidget {
  const _Body({required this.order, required this.onChanged});
  final Order order;
  final ValueChanged<Order> onChanged;

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.only(bottom: 28),
    children: [
      if (!order.status.isOver) _Map(order),
      Padding(
        padding: const EdgeInsets.fromLTRB(Shape.page, 18, Shape.page, 0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _Headline(order),
            if (order.reason != null && order.status.isOver && order.status != OrderStatus.delivered)
              Padding(
                padding: const EdgeInsets.only(top: 14),
                child: Text('«\u00a0${order.reason}\u00a0»', style: context.text.bodyLarge),
              ),
            if (order.search == CourierSearch.none && !order.status.isOver)
              _SearchAgain(order: order, onChanged: onChanged),
            if (order.handoverCode case final code? when !order.status.isOver) _Code(code, order: order),
            if (order.courier case final courier?) _Courier(courier),
            const SectionTitle('Les étapes'),
            _Steps(order),
            SectionTitle(order.kind == OrderKind.shop ? 'La commande' : 'L’envoi'),
            _Bill(order),
            const SectionTitle('Le trajet'),
            _Ends(order),
            _Cancel(order: order, onChanged: onChanged),
          ],
        ),
      ),
    ],
  );
}

class _Map extends StatelessWidget {
  const _Map(this.order);
  final Order order;

  @override
  Widget build(BuildContext context) => Obx(() {
    final moved = OrdersController.to.moves[order.id];
    final at = moved?.position ?? order.courierPosition;
    final leaving = order.status == OrderStatus.onTheWay;
    return Padding(
      padding: const EdgeInsets.fromLTRB(8, 8, 8, 0),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(Shape.plate),
        child: SizedBox(
          height: (MediaQuery.sizeOf(context).height * 0.36).clamp(220, 380),
          child: Stack(
            children: [
              Positioned.fill(
                child: DeliveryMap(
                  label: at == null
                      ? 'Carte du trajet, de ${order.pickup.label} à ${order.dropoff.label}.'
                      : 'Carte : le livreur est à ${distance(metersBetween(at.point, leaving ? order.dropoff.point : order.pickup.point))} '
                            'de ${leaving ? order.dropoff.label : order.pickup.label}.',
                  center: order.dropoff.point,
                  marks: [
                    MapMark(id: 'pickup', point: order.pickup.point, motif: order.motif, size: 46),
                    MapMark(id: 'dropoff', point: order.dropoff.point, motif: 'door', size: 46),
                  ],
                  route: order.route,
                  vehicle: at == null
                      ? null
                      : (point: at.point, heading: null, motif: order.courier?.vehicle.name ?? 'moto'),
                  fit: [order.pickup.point, order.dropoff.point, if (at != null && moved == null) at.point],
                ),
              ),
              if (order.courier?.simulated ?? false)
                Positioned(
                  left: 12,
                  top: 12,
                  child: OnMap(
                    child: ColoredBox(
                      color: context.scheme.surface,
                      child: const DemoTag(text: 'Simulation : le livreur est joué'),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  });
}

class _Headline extends StatefulWidget {
  const _Headline(this.order);
  final Order order;
  @override
  State<_Headline> createState() => _HeadlineState();
}

class _HeadlineState extends State<_Headline> {
  late final Timer _minute;

  @override
  void initState() {
    super.initState();
    // « 4 min » vieillit même quand rien n'arrive.
    _minute = Timer.periodic(const Duration(seconds: 20), (_) => setState(() {}));
  }

  @override
  void dispose() {
    _minute.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Obx(() {
    final order = widget.order;
    final eta = OrdersController.to.moves[order.id]?.eta ?? order.eta;
    final soft = context.scheme.onSurfaceVariant;
    final left = eta?.arriveAt.difference(DateTime.now()).inSeconds;
    final detail = switch (order.status) {
      OrderStatus.placed => 'Le commerce répond d’habitude en quelques minutes.',
      OrderStatus.preparing when order.readyAt != null => 'Prête vers ${clock(order.readyAt!)}.',
      OrderStatus.ready when order.search == CourierSearch.searching =>
        'Les livreurs les plus proches reçoivent la demande.',
      OrderStatus.delivered when order.endedAt != null =>
        '${day(order.endedAt!)} à ${clock(order.endedAt!)}.',
      _ => null,
    };
    return Row(
      children: [
        RimProgress(
          share: progressOf(order),
          size: 104,
          color: order.status == OrderStatus.delivered ? context.colors.leaf : null,
          child: MotifBasin(order.motif, size: 72, dim: progressOf(order) == 0),
        ),
        const SizedBox(width: 18),
        Expanded(
          child: Semantics(
            liveRegion: true,
            identifier: 'order-status',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                AnimatedSwitcher(
                  duration: Motion.of(context, Motion.normal),
                  layoutBuilder: (current, previous) =>
                      Stack(alignment: Alignment.topLeft, children: [...previous, ?current]),
                  child: Text(headlineOf(order), key: ValueKey(headlineOf(order)), style: context.sign(22)),
                ),
                if (detail != null) ...[
                  const SizedBox(height: 6),
                  Text(detail, style: context.text.bodyMedium?.copyWith(color: soft)),
                ],
                if (left != null &&
                    order.courier != null &&
                    !order.courierArrived &&
                    !order.status.isOver) ...[
                  const SizedBox(height: 8),
                  Text(
                    left < 60 ? 'Moins d’une minute' : minutes(left),
                    style: context.code(30, color: context.scheme.primary),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    eta!.stopsBefore > 0
                        ? 'Vers ${clock(eta.arriveAt)}, après ${plural(eta.stopsBefore, 'arrêt', 'arrêts')}'
                        : 'Vers ${clock(eta.arriveAt)}',
                    style: context.text.bodySmall?.copyWith(color: soft),
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  });
}

class _Code extends StatelessWidget {
  const _Code(this.code, {required this.order});
  final String code;
  final Order order;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 22),
    child: Panel(
      padding: const EdgeInsets.fromLTRB(18, 18, 18, 18),
      child: Column(
        children: [
          Semantics(
            identifier: 'handover-code',
            label: 'Code de remise : ${code.split('').join(' ')}',
            child: ExcludeSemantics(
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (final digit in code.split(''))
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      child: DigitBasin(digit, size: 62),
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          Text(
            order.recipientName == null
                ? 'Donnez ce code au livreur quand vous avez votre commande en main.'
                : 'Envoyez ce code à ${order.recipientName} : le livreur le demandera à la remise.',
            textAlign: TextAlign.center,
            style: context.text.bodyMedium,
          ),
        ],
      ),
    ),
  );
}

class _Courier extends StatelessWidget {
  const _Courier(this.courier);
  final CourierCard courier;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 14),
    child: Panel(
      padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
      child: Row(
        children: [
          MotifBasin(courier.vehicle.name, size: 58),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(courier.name, style: context.text.titleMedium),
                Text(
                  '${courier.model}, ${courier.plate}',
                  style: context.text.bodySmall?.copyWith(color: context.scheme.onSurfaceVariant),
                ),
                if (courier.deliveries > 0)
                  Text(
                    plural(courier.deliveries, 'livraison faite', 'livraisons faites'),
                    style: context.text.bodySmall?.copyWith(color: context.scheme.onSurfaceVariant),
                  ),
              ],
            ),
          ),
          if (courier.phone case final number?) CallButton(name: courier.name, number: number),
        ],
      ),
    ),
  );
}

class _Steps extends StatelessWidget {
  const _Steps(this.order);
  final Order order;

  @override
  Widget build(BuildContext context) {
    final steps = [
      for (final step in stepsOf(order))
        // Une commande arrêtée n'a pas de suite.
        if (step.at != null || !order.status.isOver) step,
    ];
    return Column(
      children: [
        for (final (index, step) in steps.indexed)
          MergeSemantics(
            child: IntrinsicHeight(
              child: Row(
                children: [
                  SizedBox(
                    width: 26,
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        if (index < steps.length - 1)
                          Positioned(
                            top: 17,
                            bottom: -17,
                            child: Container(
                              width: 3,
                              color: steps[index + 1].at == null ? context.colors.track : context.colors.rim,
                            ),
                          ),
                        Container(
                          width: 18,
                          height: 18,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: context.scheme.surface,
                            border: Border.all(
                              color: step.at == null ? context.colors.track : context.colors.rim,
                              width: step.at == null ? 3 : 5,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Text(
                        step.label,
                        style: context.text.bodyLarge?.copyWith(
                          color: step.at == null ? context.scheme.onSurfaceVariant : null,
                        ),
                      ),
                    ),
                  ),
                  if (step.at != null)
                    Text(clock(step.at!), style: context.code(17, color: context.scheme.onSurfaceVariant)),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class _Bill extends StatelessWidget {
  const _Bill(this.order);
  final Order order;

  @override
  Widget build(BuildContext context) {
    Widget line(String label, int amount, {bool strong = false}) => MergeSemantics(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 5),
        child: Row(
          children: [
            Expanded(child: Text(label, style: strong ? context.text.titleMedium : context.text.bodyLarge)),
            const SizedBox(width: 12),
            Text(francs(amount), style: context.code(strong ? 23 : 18)),
          ],
        ),
      ),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (order.contents != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Text(order.contents!, style: context.text.bodyLarge),
          ),
        for (final item in order.items)
          line(
            item.quantity > 1 ? '${item.quantity} × ${item.name}' : item.name,
            item.unitPrice * item.quantity,
          ),
        line('Livraison', order.fee),
        const Divider(height: 18),
        line(
          order.status == OrderStatus.delivered
              ? 'Payé en espèces'
              : order.payerIsSender
              ? 'À payer au départ, en espèces'
              : 'À payer à la remise, en espèces',
          order.total,
          strong: true,
        ),
      ],
    );
  }
}

class _Ends extends StatelessWidget {
  const _Ends(this.order);
  final Order order;

  @override
  Widget build(BuildContext context) {
    Widget end(String motif, Place place, {String? note, Widget? action}) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          MotifBasin(motif, size: 46),
          const SizedBox(width: 13),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(place.label, style: context.text.titleSmall),
                if (place.detail.isNotEmpty)
                  Text(
                    place.detail,
                    style: context.text.bodySmall?.copyWith(color: context.scheme.onSurfaceVariant),
                  ),
                if (note != null) Text('«\u00a0$note\u00a0»', style: context.text.bodyMedium),
              ],
            ),
          ),
          ?action,
        ],
      ),
    );
    return Column(
      children: [
        end(
          order.motif,
          order.pickup,
          action: order.shopPhone == null || order.status.isOver
              ? null
              : CallButton(name: order.title, number: order.shopPhone!),
        ),
        end('door', order.dropoff, note: order.dropoffNote),
      ],
    );
  }
}

class _SearchAgain extends StatefulWidget {
  const _SearchAgain({required this.order, required this.onChanged});
  final Order order;
  final ValueChanged<Order> onChanged;
  @override
  State<_SearchAgain> createState() => _SearchAgainState();
}

class _SearchAgainState extends State<_SearchAgain> {
  bool _busy = false;

  Future<void> _go() async {
    setState(() => _busy = true);
    try {
      widget.onChanged(await OrdersRepository.searchAgain(widget.order.id));
    } on Exception catch (error) {
      if (mounted) tell(context, '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 16),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Les livreurs proches sont tous pris. La demande reste visible pour eux.',
          style: context.text.bodyMedium,
        ),
        const SizedBox(height: 12),
        EnamelButton(
          id: 'search-again',
          label: 'Chercher encore',
          icon: IconsaxPlusLinear.refresh,
          busy: _busy,
          onPressed: _go,
        ),
      ],
    ),
  );
}

class _Cancel extends StatelessWidget {
  const _Cancel({required this.order, required this.onChanged});
  final Order order;
  final ValueChanged<Order> onChanged;

  @override
  Widget build(BuildContext context) {
    final allowed = order.kind == OrderKind.shop
        ? order.status == OrderStatus.placed
        : !order.status.isOver && order.status != OrderStatus.onTheWay;
    if (!allowed) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 22),
      child: Named(
        id: 'order-cancel',
        button: true,
        child: OutlinedButton(
          style: OutlinedButton.styleFrom(foregroundColor: context.scheme.error),
          onPressed: () => _ask(context),
          child: Text(order.kind == OrderKind.shop ? 'Annuler la commande' : 'Annuler l’envoi'),
        ),
      ),
    );
  }

  Future<void> _ask(BuildContext context) async {
    final sure = await openSheet<bool>(
      context,
      title: 'Annuler ${order.code}\u00a0?',
      builder: (context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Rien n’est encore parti : vous ne devez rien.', style: context.text.bodyLarge),
          const SizedBox(height: 18),
          EnamelButton(
            id: 'order-cancel-confirm',
            label: 'Annuler',
            tone: Tone.danger,
            onPressed: () => Navigator.pop(context, true),
          ),
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Garder')),
        ],
      ),
    );
    if (sure != true) return;
    try {
      onChanged(await OrdersRepository.cancel(order.id, null));
    } on ApiException catch (error) {
      if (context.mounted) tell(context, error.message);
    } on OfflineException catch (error) {
      if (context.mounted) tell(context, '$error');
    }
  }
}
