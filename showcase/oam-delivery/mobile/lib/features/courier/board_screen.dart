import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/common/widgets/tags.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/features/courier/courier_controller.dart';
import 'package:oam_delivery/features/courier/notices.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// Le tableau des courses que personne n'a encore prises.
class BoardScreen extends StatelessWidget {
  const BoardScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final courier = CourierController.to;
    return Obx(
      () => AppPage(
        back: false,
        title: 'À prendre',
        staleSince: courier.board.staleSince.value,
        body: Column(
          children: [
            const CourierNotices(),
            Expanded(
              child: RefreshIndicator(
                color: context.scheme.primary,
                onRefresh: courier.board.call,
                child: LoadView(
                  courier.board,
                  builder: (rows) => ListView(
                    padding: const EdgeInsets.fromLTRB(Shape.page, 16, Shape.page, 28),
                    children: rows.isEmpty
                        ? [
                            EmptyState(
                              motif: 'parcel',
                              title: 'Rien à prendre',
                              text: courier.online
                                  ? 'Les courses apparaissent ici dès qu’elles partent.'
                                  : 'Commencez votre service pour voir les courses.',
                            ),
                          ]
                        : [for (final order in rows) _Offer(order)],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Offer extends StatefulWidget {
  const _Offer(this.order);
  final AvailableOrder order;
  @override
  State<_Offer> createState() => _OfferState();
}

class _OfferState extends State<_Offer> {
  bool _busy = false;

  Future<void> _take() async {
    setState(() => _busy = true);
    try {
      await CourierController.to.take(widget.order);
      if (mounted) tell(context, '${widget.order.code} est dans votre tournée.');
    } on Exception catch (error) {
      if (mounted) tell(context, '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          OfferFacts(widget.order),
          const SizedBox(height: 14),
          EnamelButton(
            id: 'take-${widget.order.code}',
            label: 'Prendre ${widget.order.code}',
            tone: Tone.leaf,
            busy: _busy,
            onPressed: _take,
          ),
        ],
      ),
    ),
  );
}

/// Ce qu'il faut pour décider : combien, d'où, jusqu'où, quel poids.
class OfferFacts extends StatelessWidget {
  const OfferFacts(this.order, {super.key, this.leading});
  final AvailableOrder order;
  final Widget? leading;

  @override
  Widget build(BuildContext context) {
    final soft = context.scheme.onSurfaceVariant;
    final approach = order.approachMeters;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        leading ?? MotifBasin(order.motif, size: 64),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(child: Text(order.title, style: context.sign(18.5))),
                  const SizedBox(width: 8),
                  Text(francs(order.fee), style: context.code(27, color: context.colors.leaf)),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                '${order.pickup.area} vers ${order.dropoffArea}, ${distance(order.distanceMeters)}',
                style: context.text.bodyLarge,
              ),
              const SizedBox(height: 6),
              Wrap(
                spacing: 10,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (approach != null)
                    Text(
                      'Départ à ${distance(approach)} de vous',
                      style: context.text.labelMedium?.copyWith(color: soft),
                    ),
                  Text(
                    '${order.size.label}, ${weight(order.weightGrams)}',
                    style: context.text.labelMedium?.copyWith(color: soft),
                  ),
                  if (order.readyAt != null && order.readyAt!.isAfter(DateTime.now()))
                    Tag(
                      'Prête vers ${clock(order.readyAt!)}',
                      ink: context.colors.clay,
                      fill: context.colors.claySoft,
                      icon: IconsaxPlusLinear.reserve,
                    ),
                  if (order.demo) const DemoTag(),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}
